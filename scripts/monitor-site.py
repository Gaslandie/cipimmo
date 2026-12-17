"""Read-only external checks, run by the scheduled GitHub workflow."""
import json
import os
import random
import re
import socket
import ssl
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from html.parser import HTMLParser
from http.client import HTTPException

ORIGIN = 'https://cipimmo.com'
PRIVATE = '/admin/api/rentals'


class CheckError(RuntimeError):
    """Only use fixed messages and validated, non-sensitive fields here."""

    def __init__(self, message, *, retry=False):
        super().__init__(message)
        self.retry = retry


class NoRedirect(urllib.request.HTTPRedirectHandler):
    # All monitored URLs are canonical. Inspect redirects without following them.
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


opener = urllib.request.build_opener(NoRedirect())


class Assets(HTMLParser):
    def __init__(self):
        super().__init__()
        self.paths = {}

    def handle_starttag(self, tag, attributes):
        attributes = dict(attributes)
        path = attributes.get('src' if tag in ('img', 'script') else 'href', '')
        kind = 'image' if tag == 'img' else 'script' if tag == 'script' else 'style' if tag == 'link' and attributes.get('rel') == 'stylesheet' else None
        if kind and path.startswith('/') and not path.startswith('//'):
            self.paths.setdefault(kind, path)


def media_type(headers):
    value = headers.get('Content-Type', '')
    return value.partition(';')[0].strip().lower() if isinstance(value, str) else ''


def http_error(path, actual, expected, headers):
    content_type = media_type(headers)
    kind = content_type if content_type in ('text/html', 'application/json', 'text/plain') else 'autre'
    fields = [f'HTTP {actual}, attendu {expected}', kind]
    for key in ('CF-Ray', 'X-Request-ID'):
        value = headers.get(key, '')
        if isinstance(value, str) and re.fullmatch(r'(?:[a-fA-F0-9]{16}(?:-[A-Z]{3})?|[a-fA-F0-9]{32}|[a-fA-F0-9]{8}(?:-[a-fA-F0-9]{4}){3}-[a-fA-F0-9]{12})', value):
            fields.append(f'{key}={value}')
    if path == PRIVATE and 200 <= actual < 300:
        fields.append('CRITIQUE — succès anonyme inattendu sur l’API privée')
    if actual == 403:
        fields.append('accès refusé, origine à confirmer')
    retry = path != PRIVATE and actual in (403, 408, 429, 500, 502, 503, 504)
    if 'Retry-After' in headers:
        fields.append('Retry-After présent, aucune relance de ce contrôle')
        retry = False
    return CheckError(' · '.join(fields), retry=retry)


def fetch(path, expected=200):
    if not path.startswith('/') or path.startswith('//'):
        raise CheckError('Chemin hors origine')
    request = urllib.request.Request(ORIGIN + path, headers={
        'User-Agent': 'Mozilla/5.0 CIPIMMO-Monitor',
        'Accept': 'application/json' if '/api/' in path or path == '/up' else '*/*',
        'Cache-Control': 'no-cache',
    })
    # Space out the ten GETs, including the three assets, without changing identity.
    time.sleep(0.75)
    try:
        response = opener.open(request, timeout=10)
    except urllib.error.HTTPError as error:
        response = error
    with response:
        url = urllib.parse.urlsplit(response.geturl())
        if url.scheme != 'https' or url.netloc != 'cipimmo.com':
            raise CheckError('Redirection vers un autre domaine ou hors HTTPS')
        # Do not read the body of an unexpected response, even on a private 2xx.
        if response.status != expected or (path == PRIVATE and response.status != 401):
            return response.status, b'', response.headers
        limit = 8192 if path in (PRIVATE, '/up') else 2 * 1024 * 1024
        body = response.read(limit + 1)
        if len(body) > limit and path in (PRIVATE, '/up'):
            raise CheckError('Réponse JSON trop volumineuse')
        return response.status, body[:limit], response.headers


def page(path, status=200, marker=None, json_status=None):
    actual, body, headers = fetch(path, status)
    if actual != status:
        raise http_error(path, actual, status, headers)
    if marker and marker not in body.decode('utf-8'):
        raise CheckError('Contenu attendu absent')
    if json_status or path == PRIVATE:
        problem = 'Réponse privée incorrecte' if path == PRIVATE else 'Application indisponible'
        if media_type(headers) != 'application/json':
            raise CheckError(problem)
        try:
            data = json.loads(body)
        except (ValueError, RecursionError):
            raise CheckError(problem) from None
        if json_status and data != {'status': json_status}:
            raise CheckError(problem)
        if path == PRIVATE and (
            status != 401 or not isinstance(data, dict) or set(data) != {'message'}
            or not isinstance(data['message'], str) or not data['message'].strip()
        ):
            raise CheckError(problem)
    return body


def certificate():
    context = ssl.create_default_context()
    with socket.create_connection(('cipimmo.com', 443), timeout=10) as connection:
        with context.wrap_socket(connection, server_hostname='cipimmo.com') as secure:
            expires = ssl.cert_time_to_seconds(secure.getpeercert()['notAfter'])
    if expires - time.time() < 14 * 86400:
        raise CheckError('Certificat HTTPS à renouveler dans moins de 14 jours')


def assets():
    parser = Assets()
    parser.feed(page('/', marker='CIP IMMO').decode('utf-8'))
    for kind in ('image', 'script', 'style'):
        if kind not in parser.paths:
            raise CheckError(f'Ressource {kind} absente')
        body = page(parser.paths[kind])
        if not body or body.lstrip().lower().startswith(b'<!doctype html'):
            raise CheckError(f'Ressource {kind} inaccessible')


def run():
    checks = {
        'Certificat HTTPS': certificate,
        'Accueil et ressources': assets,
        'Catalogue': lambda: page('/listing-left-sidebar/', marker='Nos logements'),
        'Administration': lambda: page('/admin', marker='cip-admin'),
        'Application et base de données': lambda: page('/up', json_status='up'),
        'Protection des données privées': lambda: page(PRIVATE, status=401),
        'Sitemap': lambda: page('/sitemap.xml', marker='<urlset'),
        'Page introuvable': lambda: page('/cip-surveillance-page-absente', status=404, marker='Page introuvable'),
    }
    rows = []
    pending = checks
    failures = recovered = 0
    for attempt in (1, 2):
        if not pending:
            break
        if attempt == 2:
            # One deferred confirmation per eligible check. No retry loop per URL.
            time.sleep(random.uniform(15, 20))
        retry = {}
        for label, check in pending.items():
            stamp = datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M:%S')
            start = time.monotonic()
            problem, transient = None, False
            try:
                check()
            except CheckError as error:
                problem, transient = str(error), error.retry
            except ssl.SSLError:
                problem = 'Erreur TLS'
            except (OSError, HTTPException) as error:
                # urllib wraps TLS errors. Never output exception strings or URLs.
                cause = getattr(error, 'reason', error)
                if isinstance(cause, ssl.SSLError):
                    problem = 'Erreur TLS'
                else:
                    problem, transient = 'Erreur réseau ou protocole HTTP', True
            except (ValueError, RuntimeError):
                problem = 'Réponse ou configuration invalide'

            if problem is None:
                if attempt == 2:
                    recovered += 1
                    result = 'RÉTABLI au second essai'
                    print(f'::warning::{label} — {result}', flush=True)
                else:
                    result = 'OK'
            elif transient and attempt == 1:
                retry[label] = check
                result = f'À confirmer — {problem}'
            else:
                failures += 1
                result = f'ÉCHEC — {problem}'
                print(f'::error::{label} — {problem}', flush=True)
            elapsed = time.monotonic() - start
            print(f'{stamp} UTC — {label} — essai {attempt} ({elapsed:.1f} s) — {result}', flush=True)
            rows.append(f'| {stamp} | {label} | {attempt} | {elapsed:.1f} | {result} |')
        pending = retry

    totals = f'{len(checks) - failures}/{len(checks)} conformes'
    if recovered:
        totals += f', dont {recovered} après confirmation'
    print(totals, flush=True)
    summary = os.environ.get('GITHUB_STEP_SUMMARY')
    if summary:
        with open(summary, 'a', encoding='utf-8') as output:
            print(f'## CIP IMMO — surveillance\n\n{totals}\n', file=output)
            print('| Début UTC | Contrôle | Essai | Durée (s) | Résultat |', file=output)
            print('| --- | --- | ---: | ---: | --- |', file=output)
            print(*rows, sep='\n', file=output)
    return 1 if failures else 0


if __name__ == '__main__':
    sys.exit(run())
