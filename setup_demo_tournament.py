"""
Script per setup demo torneo finale.

Questo script prepara una demo dove:
- 2 giocatori (chess1/c1, chess2/c2) sono già iscritti a un torneo
- Il torneo è in stato "attivo" (in corso) - una finale con 2/64 posti rimasti
- I giocatori possono entrare, giocare e vincere/perdere

Esegui questo script dalla ROOT del repo per resettare la situazione della demo.

Esempio: python setup_demo_tournament.py
"""

import sys
import os

# Cambia la working directory a server/ per far funzionare il path relativo del database
server_dir = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'server')
os.chdir(server_dir)

# Aggiungi la cartella server al path per poter importare i moduli
sys.path.insert(0, server_dir)

from database import engine, Base, SessionLocal, Profile, Tournament, TournamentBooked, TournamentPast, EloHistory
from datetime import datetime, timedelta

# Nome del torneo demo (usato per identificarlo e rimuoverlo)
DEMO_TOURNAMENT_NAME = "Beginner Final Cup"
DEMO_PLAYERS = ["chess1", "chess2"]


def cleanup_demo_data(db):
    """Rimuove tutti i dati relativi alla demo precedente."""
    print("\n[1/4] Pulizia dati demo precedenti...")
    
    # Trova i profili demo
    demo_profiles = db.query(Profile).filter(Profile.username.in_(DEMO_PLAYERS)).all()
    demo_profile_ids = [p.id_profile for p in demo_profiles]
    
    if demo_profile_ids:
        # Rimuovi TournamentBooked per questi profili
        deleted_booked = db.query(TournamentBooked).filter(
            TournamentBooked.id_profile.in_(demo_profile_ids)
        ).delete(synchronize_session=False)
        print(f"  - Rimossi {deleted_booked} booking dei giocatori demo")
        
        # Rimuovi TournamentPast per questi profili
        deleted_past = db.query(TournamentPast).filter(
            TournamentPast.id_profile.in_(demo_profile_ids)
        ).delete(synchronize_session=False)
        print(f"  - Rimossi {deleted_past} risultati passati dei giocatori demo")
        
        # Rimuovi EloHistory per questi profili
        deleted_elo = db.query(EloHistory).filter(
            EloHistory.id_profile.in_(demo_profile_ids)
        ).delete(synchronize_session=False)
        print(f"  - Rimossi {deleted_elo} record elo history dei giocatori demo")
        
        # Rimuovi i profili demo
        for profile in demo_profiles:
            db.delete(profile)
        print(f"  - Rimossi {len(demo_profiles)} profili demo")
    else:
        print("  - Nessun profilo demo trovato da rimuovere")
    
    # Rimuovi il torneo demo (con cascade, rimuoverà anche i booking associati)
    demo_tournaments = db.query(Tournament).filter(
        Tournament.name == DEMO_TOURNAMENT_NAME
    ).all()
    
    if demo_tournaments:
        for t in demo_tournaments:
            db.delete(t)
        print(f"  - Rimossi {len(demo_tournaments)} tornei demo")
    else:
        print("  - Nessun torneo demo trovato da rimuovere")
    
    db.commit()
    print("  ✓ Pulizia completata!")


def create_demo_profiles(db):
    """Crea i 2 profili per la demo con ELO history dettagliata."""
    print("\n[2/4] Creazione profili demo...")
    
    # Crea i profili
    profiles = [
        Profile(
            username="chess1",
            password="c1",
            checkpoint=1,
            nationality="IT",
            current_elo=350  # ELO finale dopo le 3 vittorie
        ),
        Profile(
            username="chess2",
            password="c2",
            checkpoint=1,
            nationality="IT",
            current_elo=350  # ELO finale dopo le 3 vittorie
        )
    ]
    
    db.add_all(profiles)
    db.commit()
    
    # --- ELO History di chess1 ---
    now = datetime.now()
    # Iniziale: 3 giorni fa
    db.add(EloHistory(
        id_profile=profiles[0].id_profile, 
        elo=200, 
        timestamp=now - timedelta(days=3)
    ))
    # Ottavi: 1h 45m fa
    db.add(EloHistory(
        id_profile=profiles[0].id_profile, 
        elo=250, 
        timestamp=now - timedelta(minutes=105)
    ))
    # Quarti: 1h 10m fa
    db.add(EloHistory(
        id_profile=profiles[0].id_profile, 
        elo=300, 
        timestamp=now - timedelta(minutes=70)
    ))
    # Semifinali: 30m fa
    db.add(EloHistory(
        id_profile=profiles[0].id_profile, 
        elo=350, 
        timestamp=now - timedelta(minutes=30)
    ))

    # --- ELO History di chess2 ---
    # Iniziale: 2.5 giorni fa
    db.add(EloHistory(
        id_profile=profiles[1].id_profile, 
        elo=200, 
        timestamp=now - timedelta(days=2.5)
    ))
    # Ottavi: 1h 40m fa
    db.add(EloHistory(
        id_profile=profiles[1].id_profile, 
        elo=250, 
        timestamp=now - timedelta(minutes=100)
    ))
    # Quarti: 1h 05m fa
    db.add(EloHistory(
        id_profile=profiles[1].id_profile, 
        elo=300, 
        timestamp=now - timedelta(minutes=65)
    ))
    # Semifinali: 25m fa
    db.add(EloHistory(
        id_profile=profiles[1].id_profile, 
        elo=350, 
        timestamp=now - timedelta(minutes=25)
    ))
        
    db.commit()
    
    print("  - Creato profilo: chess1 (password: c1) - ELO: 350 (History: 200 -> 250 -> 300 -> 350)")
    print("  - Creato profilo: chess2 (password: c2) - ELO: 350 (History: 200 -> 250 -> 300 -> 350)")
    
    print("  ✓ Profili creati!")
    return profiles



def create_demo_tournament(db):
    """Crea il torneo demo in stato 'attivo' (finale)."""
    print("\n[3/4] Creazione torneo demo...")
    
    # Il torneo è iniziato 2 ore fa (quindi è in corso)
    start_time = datetime.now() - timedelta(hours=2)
    
    tournament = Tournament(
        name=DEMO_TOURNAMENT_NAME,
        image="magic_cup.png",  # Usa un'immagine esistente
        start_date=start_time,
        n_players=16,           # Era un torneo da 16 giocatori
        elo_min=0,              # Aperto a tutti
        type="10",           # Torneo blitz (10 min)
        status="attivo"         # In corso!
    )
    
    db.add(tournament)
    db.commit()
    
    print(f"  - Creato torneo: {tournament.name}")
    print(f"    • Tipo: {tournament.type}")
    print(f"    • Stato: {tournament.status}")
    print(f"    • Iniziato: {tournament.start_date.strftime('%d/%m/%Y %H:%M')}")
    print(f"    • Giocatori max: {tournament.n_players}")
    print(f"    • ELO minimo: {tournament.elo_min}")
    print("  ✓ Torneo creato!")
    
    return tournament


def book_players_to_tournament(db, profiles, tournament):
    """Prenota entrambi i giocatori per il torneo."""
    print("\n[4/4] Prenotazione giocatori al torneo...")
    
    for profile in profiles:
        booking = TournamentBooked(
            id_tournament=tournament.id_tournament,
            id_profile=profile.id_profile
        )
        db.add(booking)
        print(f"  - {profile.username} prenotato per '{tournament.name}'")
    
    db.commit()
    print("  ✓ Prenotazioni completate!")


def main():
    print("=" * 60)
    print("  SETUP DEMO TORNEO FINALE")
    print("=" * 60)
    print("\nQuesto script prepara la demo con:")
    print("  • 2 giocatori: chess1 (pwd: c1), chess2 (pwd: c2)")
    print("  • 1 torneo finale in corso (2/16 rimasti)")
    print("  • Entrambi i giocatori prenotati per la finale")
    
    db = SessionLocal()
    
    try:
        # Step 1: Pulizia dati precedenti
        cleanup_demo_data(db)
        
        # Step 2: Crea profili demo
        profiles = create_demo_profiles(db)
        
        # Step 3: Crea torneo demo
        tournament = create_demo_tournament(db)
        
        # Step 4: Prenota i giocatori
        book_players_to_tournament(db, profiles, tournament)
        
        # Riepilogo finale
        print("\n" + "=" * 60)
        print("  SETUP COMPLETATO CON SUCCESSO!")
        print("=" * 60)
        print("\n📋 Credenziali per la demo:")
        print("   ┌──────────────────────────────────────┐")
        print("   │  Giocatore 1:  chess1  /  c1         │")
        print("   │  Giocatore 2:  chess2  /  c2         │")
        print("   └──────────────────────────────────────┘")
        print("\n🎮 Come usare la demo:")
        print("   1. Avvia il server: cd server && python server.py")
        print("   2. Apri 2 browser/tab in incognito")
        print("   3. Fai login con chess1 su uno e chess2 sull'altro")
        print("   4. Entrambi vedranno il torneo 'Demo Finale Cup' come ATTIVO")
        print("   5. Cliccando 'Play' entreranno nella partita finale")
        print("   6. Il vincitore vedrà 'Hai vinto!', il perdente 'Seconda posizione'")
        print("\n⚠️  NOTA: Solo chess1 e chess2 vedranno questo torneo")
        print("          Altri utenti non lo vedranno (non sono iscritti)")
        
    except Exception as e:
        print(f"\n Errore: {e}")
        db.rollback()
        raise
    finally:
        db.close()


if __name__ == "__main__":
    main()
