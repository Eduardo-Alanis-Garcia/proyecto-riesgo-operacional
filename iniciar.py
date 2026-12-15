"""Sirve el proyecto solo en el equipo local. No requiere paquetes de Python."""
import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


def main():
    parser = argparse.ArgumentParser(description="Monitor local de abonos SPEI")
    parser.add_argument("--puerto", type=int, default=8725, help="Puerto local, por defecto 8725")
    port = parser.parse_args().puerto
    root = Path(__file__).resolve().parent
    handler = partial(SimpleHTTPRequestHandler, directory=str(root))
    try:
        server = ThreadingHTTPServer(("127.0.0.1", port), handler)
    except OSError as exc:
        parser.error(f"{exc}. Prueba otro puerto con --puerto 8726")
    with server:
        print(f"Abre http://127.0.0.1:{server.server_port}/web/ en el navegador.", flush=True)
        print("Para terminar, presiona Ctrl+C.", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
