import contextlib
import importlib.util
import io
from pathlib import Path
import tempfile
import unittest
from unittest.mock import MagicMock, patch

spec = importlib.util.spec_from_file_location('monitor', Path(__file__).resolve().parents[1] / 'scripts/monitor-site.py')
monitor = importlib.util.module_from_spec(spec)
spec.loader.exec_module(monitor)


class SiteMonitorTest(unittest.TestCase):
    def setUp(self):
        env = patch.dict(monitor.os.environ, {'GITHUB_STEP_SUMMARY': ''})
        env.start()
        self.addCleanup(env.stop)

    def test_certificate_expiring_soon_is_a_failure(self):
        for expiry, fails in [('Jan 02 00:00:00 1970 GMT', True), ('Jan 31 00:00:00 1970 GMT', False)]:
            with self.subTest(expiry=expiry), patch.object(monitor.socket, 'create_connection'), \
                 patch.object(monitor.ssl, 'create_default_context') as context, patch.object(monitor.time, 'time', return_value=0):
                context.return_value.wrap_socket.return_value.__enter__.return_value.getpeercert.return_value = {'notAfter': expiry}
                if fails:
                    with self.assertRaisesRegex(RuntimeError, '14 jours'):
                        monitor.certificate()
                else:
                    monitor.certificate()

    def test_fetch_refuses_a_redirect_to_another_domain(self):
        response = io.BytesIO(b'wrong site')
        response.geturl = lambda: 'https://other.example/'
        with patch.object(monitor.opener, 'open', return_value=response), patch.object(monitor.time, 'sleep'):
            with self.assertRaisesRegex(RuntimeError, 'autre domaine'):
                monitor.fetch('/')

    def test_http_errors_wrong_content_and_false_health_are_failures(self):
        cases = [
            ((503, b'Unavailable', {}), {}, 'HTTP 503'),
            ((200, b'wrong page', {}), {'marker': 'CIP IMMO'}, 'Contenu attendu'),
            ((200, b'{"status":"down"}', {'Content-Type': 'application/json'}), {'json_status': 'up'}, 'indisponible'),
            ((401, b'<html>error</html>', {'Content-Type': 'text/html'}), {'status': 401}, 'privée incorrecte'),
        ]
        for response, options, message in cases:
            with self.subTest(message=message), patch.object(monitor, 'fetch', return_value=response):
                with self.assertRaisesRegex(RuntimeError, message):
                    path = '/up' if 'json_status' in options else monitor.PRIVATE if options.get('status') == 401 else '/'
                    monitor.page(path, **options)

    def test_expected_private_access_refusal_is_a_success(self):
        with patch.object(monitor, 'fetch', return_value=(401, b'{"message":"Connexion requise"}', {'Content-Type': 'application/json'})):
            self.assertEqual(b'{"message":"Connexion requise"}', monitor.page('/admin/api/rentals', status=401))

    def test_missing_or_broken_static_assets_are_failures(self):
        home = b'<img src="/image.webp"><script src="/app.js"></script><link rel="stylesheet" href="/app.css">'
        with patch.object(monitor, 'page', side_effect=[home, b'photo', b'<!DOCTYPE html>error']):
            with self.assertRaisesRegex(RuntimeError, 'script inaccessible'):
                monitor.assets()
        with patch.object(monitor, 'page', return_value=b'<img src="https://other.example/photo.webp">'):
            with self.assertRaisesRegex(RuntimeError, 'image absente'):
                monitor.assets()

    def test_persistent_failures_return_nonzero_and_all_other_checks_still_run(self):
        with patch.object(monitor, 'certificate'), patch.object(monitor, 'assets'), \
             patch.object(monitor, 'page', side_effect=OSError('site indisponible')) as page, \
             patch.object(monitor.time, 'sleep') as sleep, \
             contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
            self.assertEqual(1, monitor.run())
            self.assertEqual(12, page.call_count)
            sleep.assert_called_once()

    def test_transient_failure_retries_and_success_returns_zero(self):
        with patch.object(monitor, 'certificate', side_effect=[OSError('réseau'), None]) as certificate, \
             patch.object(monitor, 'assets'), patch.object(monitor, 'page'), \
             patch.object(monitor.time, 'sleep') as sleep, contextlib.redirect_stdout(io.StringIO()):
            self.assertEqual(0, monitor.run())
            self.assertEqual(2, certificate.call_count)
            sleep.assert_called_once()
            self.assertTrue(15 <= sleep.call_args.args[0] <= 20)


    def simulate(self, overrides):
        json_headers = {'Content-Type': 'application/json; charset=utf-8'}
        responses = {
            '/listing-left-sidebar/': (200, b'Nos logements', {}),
            '/admin': (200, b'cip-admin', {}),
            '/up': (200, b'{"status":"up"}', json_headers),
            monitor.PRIVATE: (401, b'{"message":"Connexion requise"}', json_headers),
            '/sitemap.xml': (200, b'<urlset>', {}),
            '/cip-surveillance-page-absente': (404, b'Page introuvable', {}),
        }
        calls = []

        def fetch(path, status):
            calls.append(path)
            if overrides.get(path):
                response = overrides[path].pop(0)
                if isinstance(response, Exception):
                    raise response
                return response
            return responses[path]

        with tempfile.TemporaryDirectory() as tmp:
            target = Path(tmp) / 'summary.md'
            console = io.StringIO()
            with patch.dict(monitor.os.environ, {'GITHUB_STEP_SUMMARY': str(target)}), \
                 patch.object(monitor, 'certificate'), patch.object(monitor, 'assets'), \
                 patch.object(monitor, 'fetch', side_effect=fetch), patch.object(monitor.time, 'sleep') as wait, \
                 contextlib.redirect_stdout(console), contextlib.redirect_stderr(console):
                code = monitor.run()
            return code, calls, console.getvalue(), target.read_text(encoding='utf-8'), wait.call_count

    def test_normal_schedule_checks_all_eight(self):
        code, calls, log, summary, waits = self.simulate({})
        self.assertEqual((0, 6, 0), (code, len(calls), waits))
        self.assertIn('8/8 conformes', summary)
        self.assertNotIn('::warning::', log)

    def test_three_403s_only_retry_after_the_other_checks_and_remain_failures(self):
        denied = (403, b'forbidden', {'Content-Type': 'text/html'})
        paths = ['/admin', '/up', '/cip-surveillance-page-absente']
        code, calls, log, summary, waits = self.simulate({path: [denied, denied] for path in paths})
        self.assertEqual((1, 1), (code, waits))
        self.assertEqual(calls[6:], paths)
        self.assertEqual(calls.count(monitor.PRIVATE), 1)
        self.assertIn('5/8 conformes', log)
        self.assertEqual(summary.count('HTTP 403, attendu 200'), 4)
        self.assertEqual(summary.count('HTTP 403, attendu 404'), 2)
        self.assertEqual(log.count('::error::'), 3)

    def test_both_http_statuses_remain_visible(self):
        code, calls, log, summary, waits = self.simulate({'/up': [(503, b'', {}), (403, b'', {})]})
        self.assertEqual((code, waits), (1, 1))
        self.assertLess(summary.index('HTTP 503'), summary.index('HTTP 403'))

    def test_transient_403_is_visible_as_recovered_without_leaking_headers_or_body(self):
        headers = {'X-Request-ID': 'facefeed12345678', 'CF-Ray': 'secret\n::error::injected',
                   'Set-Cookie': 'secret', 'Content-Type': 'secret', 'Authorization': 'secret'}
        code, calls, log, summary, waits = self.simulate({'/admin': [(403, b'secret', headers)]})
        self.assertEqual((0, 2, 1), (code, calls.count('/admin'), waits))
        self.assertIn('::warning::', log)
        self.assertIn('RÉTABLI', summary)
        self.assertIn('facefeed12345678', summary)
        self.assertNotIn('secret', log + summary)
        self.assertNotIn('injected', log + summary)

    def test_api_does_not_accept_anonymous_success_or_generic_denial(self):
        for status in (200, 204, 302, 403, 404, 503):
            with self.subTest(status=status):
                code, calls, log, summary, waits = self.simulate({monitor.PRIVATE: [(status, b'secret', {})]})
                self.assertEqual((1, 1, 0), (code, calls.count(monitor.PRIVATE), waits))
                self.assertNotIn('secret', log + summary)
                if status < 300:
                    self.assertIn('CRITIQUE', summary)

    def test_api_requires_a_valid_error_message_without_private_fields(self):
        for body in (b'not-json', b'[]', b'{}', b'{"message":" "}', b'{"message":"denied","items":["secret"]}'):
            with self.subTest(body=body):
                response = (401, body, {'Content-Type': 'application/json'})
                code, calls, log, summary, waits = self.simulate({monitor.PRIVATE: [response]})
                self.assertEqual((1, 0), (code, waits))
                self.assertNotIn('secret', log + summary)

    def test_unexpected_private_body_is_not_read(self):
        response = MagicMock(status=200, headers={})
        response.geturl.return_value = monitor.ORIGIN + monitor.PRIVATE
        with patch.object(monitor.opener, 'open') as request, patch.object(monitor.time, 'sleep') as pause:
            request.return_value = response
            with self.assertRaisesRegex(monitor.CheckError, 'CRITIQUE'):
                monitor.page(monitor.PRIVATE, status=401)
            response.read.assert_not_called()
            pause.assert_called_once_with(0.75)
            self.assertEqual('GET', request.call_args.args[0].get_method())

    def test_retry_after_and_redirect_are_not_retried(self):
        for status, headers in [(429, {'Retry-After': '60'}), (503, {'Retry-After': '60'}), (302, {})]:
            with self.subTest(status=status):
                code, calls, log, summary, waits = self.simulate({'/up': [(status, b'', headers)]})
                self.assertEqual((1, 1, 0), (code, calls.count('/up'), waits))

    def test_foreign_or_downgrade_redirects_never_issue_a_second_request(self):
        for location in ('https://other.example/', 'http://cipimmo.com/', '/admin'):
            with self.subTest(location=location):
                opener = monitor.urllib.request.build_opener(monitor.NoRedirect(), monitor.urllib.request.ProxyHandler({}))
                response = io.BytesIO(b'')
                response.code = response.status = 302
                response.msg = 'Found'
                response.info = lambda: {'Location': location}
                response.geturl = lambda: monitor.ORIGIN + '/up'
                with patch.object(monitor, 'opener', opener), patch.object(monitor.time, 'sleep'), \
                     patch.object(opener, '_open', return_value=response) as transport:
                    with self.assertRaisesRegex(monitor.CheckError, 'HTTP 302'):
                        monitor.page('/up')
                    transport.assert_called_once()

    def test_network_error_text_and_exception_details_are_private(self):
        code, calls, log, summary, waits = self.simulate({'/up': [OSError('secret\n::error::bad')]})
        self.assertEqual((0, 1), (code, waits))
        self.assertNotIn('secret', log + summary)
        self.assertNotIn('::error::', log)
        self.assertIn('RÉTABLI', summary)

    def test_http_error_objects_for_expected_401_and_404_are_checked_like_responses(self):
        cases = [
            (monitor.PRIVATE, 401, b'{"message":"Connexion requise"}', 'application/json', None),
            ('/cip-surveillance-page-absente', 404, b'Page introuvable', 'text/html', 'Page introuvable'),
        ]
        for path, status, body, kind, marker in cases:
            error = monitor.urllib.error.HTTPError(
                monitor.ORIGIN + path, status, 'error', {'Content-Type': kind}, io.BytesIO(body)
            )
            with self.subTest(status=status), patch.object(monitor.time, 'sleep'), \
                 patch.object(monitor.opener, 'open', side_effect=error):
                self.assertEqual(body, monitor.page(path, status=status, marker=marker))
                self.assertTrue(error.closed)

    def test_wrong_health_shape_type_or_status_never_passes(self):
        for body, kind in [(b'{"status":"up"}', 'text/html'), (b'[]', 'application/json'),
                           (b'{"status":"down"}', 'application/json'), (b'bad', 'application/json')]:
            with self.subTest(body=body):
                code, calls, log, summary, waits = self.simulate({'/up': [(200, body, {'Content-Type': kind})]})
                self.assertEqual((1, 0), (code, waits))


if __name__ == '__main__':
    unittest.main()
