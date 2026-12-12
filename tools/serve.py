"""Build once, then serve the project on localhost (rebuild after edits)."""
from pathlib import Path
import argparse, functools, http.server, subprocess, sys, webbrowser
ROOT = Path(__file__).resolve().parents[1]

def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--port', type=int, default=8000)
    p.add_argument('--open', action='store_true', help='open browser after server binds')
    p.add_argument('--compile', action='store_true', help='open the scene compiler/export page')
    args = p.parse_args()
    subprocess.run([sys.executable, str(ROOT/'tools/build.py')], check=True)
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(ROOT))
    with http.server.ThreadingHTTPServer(('127.0.0.1', args.port), handler) as server:
        url = f'http://127.0.0.1:{server.server_port}/'
        print(url, flush=True)
        if args.open:
            webbrowser.open(url+('?compile=1' if args.compile else ''), new=2)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass

if __name__ == '__main__': main()
