import argparse
from pathlib import Path


def main():
    parser = argparse.ArgumentParser(description="API local do Arquivo da Democracia")
    parser.add_argument("--reload", action="store_true", help="Recarregar alterações no backend")
    parser.add_argument("--port", type=int, default=8000, help="Porta local (padrão: 8000)")
    args = parser.parse_args()
    if not 1 <= args.port <= 65535:
        parser.error("A porta deve estar entre 1 e 65535")

    from dotenv import load_dotenv
    import uvicorn

    server_dir = Path(__file__).resolve().parent
    load_dotenv(server_dir / ".env")
    print(f"API carregada de: {server_dir}", flush=True)
    uvicorn.run(
        "app:app",
        app_dir=str(server_dir),
        host="127.0.0.1",
        port=args.port,
        reload=args.reload,
        reload_dirs=[str(server_dir)] if args.reload else None,
    )


if __name__ == "__main__":
    main()
