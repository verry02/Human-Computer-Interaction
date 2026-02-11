"""
Script per avviare il server Flask e la webapp React.
1. Termina i processi sulle porte 5000 (server) e 5173 (webapp)
2. Avvia il server Flask
3. Avvia la webapp Vite e apre Chrome all'indirizzo della webapp
"""

import subprocess
import time
import os

import sys

# Porte utilizzate
SERVER_PORT = 5000
WEBAPP_PORT = 5173

# Directory del progetto
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
SERVER_DIR = os.path.join(BASE_DIR, "server")
WEBAPP_DIR = os.path.join(BASE_DIR, "chess-app")


def kill_process_on_port(port):
    """Termina il processo sulla porta specificata (Windows)."""
    print(f"[INFO] Cerco processi sulla porta {port}...")
    try:
        result = subprocess.run(['netstat', '-ano'], capture_output=True, text=True)
        lines = result.stdout.splitlines()
        
        target_pid = None
        for line in lines:
            if f":{port}" in line and "LISTENING" in line:
                parts = line.split()
                target_pid = parts[-1]
                break
        
        if target_pid:
            print(f"[INFO] Trovato processo con PID {target_pid} sulla porta {port}. Termino...")
            subprocess.run(['taskkill', '/F', '/PID', target_pid], check=True)
            print(f"[OK] Processo sulla porta {port} terminato con successo.")
        else:
            print(f"[INFO] Nessun processo trovato sulla porta {port}.")
            
    except subprocess.CalledProcessError as e:
        print(f"[ERRORE] Errore nell'esecuzione del comando: {e}")
    except Exception as e:
        print(f"[ERRORE] Errore inaspettato: {e}")


def start_server():
    """Avvia il server Flask."""
    print(f"\n[INFO] Avvio server Flask sulla porta {SERVER_PORT}...")
    
    # Trova il python nel venv se esiste
    venv_python = os.path.join(SERVER_DIR, "venv", "Scripts", "python.exe")
    if os.path.exists(venv_python):
        python_cmd = venv_python
        print(f"[INFO] Uso Python dal venv: {venv_python}")
    else:
        python_cmd = sys.executable
        print(f"[INFO] Uso Python di sistema: {python_cmd}")
    
    # Avvia il server in un nuovo terminale
    subprocess.Popen(
        f'start cmd /k "{python_cmd}" server.py',
        shell=True,
        cwd=SERVER_DIR
    )
    print(f"[OK] Server avviato!")


def start_webapp():
    """Avvia la webapp React con Vite e apre Chrome."""
    print(f"\n[INFO] Avvio webapp Vite sulla porta {WEBAPP_PORT}...")
    
    # Controlla se node_modules esiste, altrimenti installa le dipendenze
    node_modules_path = os.path.join(WEBAPP_DIR, "node_modules")
    if not os.path.exists(node_modules_path):
        print(f"[INFO] node_modules non trovato. Eseguo npm install...")
        install_result = subprocess.run(
            'npm install',
            shell=True,
            cwd=WEBAPP_DIR
        )
        if install_result.returncode != 0:
            print(f"[ERRORE] npm install fallito!")
            return
        print(f"[OK] Dipendenze installate!")
    
    # Avvia npm run dev in un nuovo terminale
    subprocess.Popen(
        'start cmd /k npm run dev',
        shell=True,
        cwd=WEBAPP_DIR
    )
    print(f"[OK] Webapp avviata!")
    
    # Aspetta un po' che Vite si avvii
    print(f"[INFO] Attendo che la webapp sia pronta...")
    time.sleep(3)
    
    # Opzione disabilitata: non aprire Chrome automaticamente
    # webapp_url = f"http://localhost:{WEBAPP_PORT}"
    # print(f"[INFO] Apro Chrome all'indirizzo: {webapp_url}")
    
    # Prova ad aprire con Chrome specificamente
    # try:
    #     chrome_path = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
    #     if os.path.exists(chrome_path):
    #         webbrowser.register('chrome', None, webbrowser.BackgroundBrowser(chrome_path))
    #         webbrowser.get('chrome').open(webapp_url)
    #     else:
    #         # Fallback al browser predefinito
    #         webbrowser.open(webapp_url)
    # except Exception:
    #     webbrowser.open(webapp_url)
    
    print(f"[OK] Webapp pronta! Apri manualmente http://localhost:{WEBAPP_PORT}")


def main():
    print("=" * 60)
    print("       SCRIPT DI AVVIO - Chess App")
    print("=" * 60)
    
    # Step 1: Termina i processi esistenti
    print("\n[STEP 1] Termino i processi esistenti...")
    kill_process_on_port(SERVER_PORT)
    kill_process_on_port(WEBAPP_PORT)
    
    # Aspetta un momento per assicurarsi che le porte siano liberate
    time.sleep(1)
    
    # Step 2: Avvia il server
    print("\n[STEP 2] Avvio il server Flask...")
    start_server()
    
    # Aspetta che il server si avvii
    time.sleep(2)
    
    # Step 3: Avvia la webapp
    print("\n[STEP 3] Avvio la webapp (senza aprire Chrome)...")
    start_webapp()
    
    print("\n" + "=" * 60)
    print("       TUTTO AVVIATO CON SUCCESSO!")
    print("=" * 60)
    print(f"\n  Server:  http://localhost:{SERVER_PORT}")
    print(f"  Webapp:  http://localhost:{WEBAPP_PORT}")
    print("\n  Premi CTRL+C per terminare lo script.")
    print("  (I terminali del server e webapp rimarranno aperti)")
    print("=" * 60)


if __name__ == "__main__":
    main()
