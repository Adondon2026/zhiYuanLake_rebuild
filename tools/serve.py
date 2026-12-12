"""Build once, then serve the project on localhost (rebuild after edits)."""
from pathlib import Path
import argparse, functools, http.server, subprocess, sys
ROOT = Path(__file__).resolve().parents[1]

def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--port', type=int, default=8000)
    args = p.parse_args()
    subprocess.run([sys.executable, str(ROOT/'tools/build.py')], check=True)
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(ROOT))
    with http.server.ThreadingHTTPServer(('127.0.0.1', args.port), handler) as server:
        print(f'http://127.0.0.1:{args.port}', flush=True)
        server.serve_forever()

if __name__ == '__main__': main()
