"""
CRUD operations for the new Tournament system.
Tournaments are programmed and fixed - no dynamic rooms.
"""

from sqlalchemy.orm import Session
from sqlalchemy import or_, and_
from database import Tournament, TournamentBooked, TournamentPast, Profile
from datetime import datetime
from crud.profile import get_profile_current_elo


# ==========================================
# TOURNAMENT CRUD
# ==========================================

def get_all_tournaments(db: Session):
    """Get all tournaments ordered by start date descending."""
    return db.query(Tournament).order_by(Tournament.start_date.desc()).all()


def get_tournament_by_id(db: Session, id_tournament: int):
    """Get a single tournament by ID."""
    return db.query(Tournament).filter(Tournament.id_tournament == id_tournament).first()


def create_tournament(
    db: Session, 
    name: str, 
    start_date: datetime, 
    n_players: int = 8,
    elo_min: int = 0,
    tournament_type: str = "5",
    status: str = "prenotabile",
    image: str = None
):
    """
    Create a new tournament.
    - n_players must be a power of 2
    - type: "5", "10", "15"
    - status: "prenotabile", "attivo", "concluso"
    """
    tournament = Tournament(
        name=name,
        image=image,
        start_date=start_date,
        n_players=n_players,
        elo_min=elo_min,
        type=tournament_type,
        status=status
    )
    db.add(tournament)
    db.commit()
    db.refresh(tournament)
    return tournament


def update_tournament_status(db: Session, id_tournament: int, new_status: str):
    """Update tournament status."""
    tournament = get_tournament_by_id(db, id_tournament)
    if tournament:
        tournament.status = new_status
        db.commit()
    return tournament


def delete_tournament(db: Session, id_tournament: int):
    """Delete a tournament and all related bookings/results."""
    tournament = get_tournament_by_id(db, id_tournament)
    if not tournament:
        return False, "Tournament not found"
    
    db.delete(tournament)
    db.commit()
    return True, "Tournament deleted"


# ==========================================
# TOURNAMENT QUERIES  
# ==========================================

def get_upcoming_tournaments(db: Session, id_profile: int = None):
    """
    Get all tournaments with status 'prenotabile' where the user is NOT enrolled.
    These are tournaments the user can subscribe to.
    """
    query = db.query(Tournament).filter(Tournament.status == "prenotabile")
    
    if id_profile:
        # Exclude tournaments where user is already booked
        booked_ids_subq = db.query(TournamentBooked.id_tournament).filter(
            TournamentBooked.id_profile == id_profile
        )
        # Use a list comprehension to avoid SQLAlchemy subquery warning
        booked_ids = [b.id_tournament for b in booked_ids_subq.all()]
        if booked_ids:
            query = query.filter(Tournament.id_tournament.notin_(booked_ids))
    
    return query.order_by(Tournament.start_date.asc()).all()



def get_my_tournaments(db: Session, id_profile: int):
    """
    Get tournaments where the user is enrolled (booked).
    Includes both 'prenotabile' and 'attivo' status tournaments.
    """
    booked = db.query(TournamentBooked).filter(
        TournamentBooked.id_profile == id_profile
    ).all()
    
    tournament_ids = [b.id_tournament for b in booked]
    
    if not tournament_ids:
        return []
    
    tournaments = db.query(Tournament).filter(
        Tournament.id_tournament.in_(tournament_ids),
        Tournament.status.in_(["prenotabile", "attivo"])
    ).order_by(Tournament.start_date.asc()).all()
    
    return tournaments


def get_past_tournaments(db: Session, id_profile: int):
    """
    Get past tournaments where the user participated.
    Returns tournaments with the user's final position.
    """
    past_results = db.query(TournamentPast).filter(
        TournamentPast.id_profile == id_profile
    ).all()
    
    results = []
    for result in past_results:
        tournament = result.tournament
        # Attach user_position as custom attribute
        tournament.user_position = result.position
        results.append(tournament)
    
    # Sort by start_date descending (most recent first)
    results.sort(key=lambda t: t.start_date, reverse=True)
    return results


def get_tournament_current_players(db: Session, id_tournament: int):
    """Get the count of players currently booked for a tournament."""
    return db.query(TournamentBooked).filter(
        TournamentBooked.id_tournament == id_tournament
    ).count()


# ==========================================
# BOOKING OPERATIONS
# ==========================================

def subscribe_to_tournament(db: Session, id_tournament: int, id_profile: int):
    """
    Subscribe a player to a tournament.
    Returns (success, message).
    """
    # Get tournament
    tournament = get_tournament_by_id(db, id_tournament)
    if not tournament:
        return None, "Tournament not found"
    
    # Check status
    if tournament.status != "prenotabile":
        return None, "Tournament is not open for booking"
    
    # Check if already booked
    existing = db.query(TournamentBooked).filter(
        TournamentBooked.id_tournament == id_tournament,
        TournamentBooked.id_profile == id_profile
    ).first()
    if existing:
        return None, "Already subscribed to this tournament"
    
    # Check player count
    current_count = get_tournament_current_players(db, id_tournament)
    if current_count >= tournament.n_players:
        return None, "Tournament is full"
    
    # Check ELO requirement
    profile = db.query(Profile).filter(Profile.id_profile == id_profile).first()
    if not profile:
        return None, "Profile not found"
    
    current_elo = get_profile_current_elo(db, id_profile)
    if current_elo < tournament.elo_min:
        return None, f"ELO too low. Required: {tournament.elo_min}, yours: {current_elo}"
    
    # Create booking
    booking = TournamentBooked(
        id_tournament=id_tournament,
        id_profile=id_profile
    )
    db.add(booking)
    db.commit()
    
    return booking, "Successfully subscribed"


def unsubscribe_from_tournament(db: Session, id_tournament: int, id_profile: int):
    """
    Unsubscribe a player from a tournament.
    Returns (success, message).
    """
    # Get tournament
    tournament = get_tournament_by_id(db, id_tournament)
    if not tournament:
        return False, "Tournament not found"
    
    # Check status - can only unsubscribe from prenotabile tournaments
    if tournament.status != "prenotabile":
        return False, "Cannot unsubscribe from an active or completed tournament"
    
    # Find booking
    booking = db.query(TournamentBooked).filter(
        TournamentBooked.id_tournament == id_tournament,
        TournamentBooked.id_profile == id_profile
    ).first()
    
    if not booking:
        return False, "Not subscribed to this tournament"
    
    db.delete(booking)
    db.commit()
    
    return True, "Successfully unsubscribed"


def is_user_subscribed(db: Session, id_tournament: int, id_profile: int) -> bool:
    """Check if user is subscribed to a tournament."""
    booking = db.query(TournamentBooked).filter(
        TournamentBooked.id_tournament == id_tournament,
        TournamentBooked.id_profile == id_profile
    ).first()
    return booking is not None


# ==========================================
# PAST TOURNAMENT RESULTS
# ==========================================

def add_past_result(db: Session, id_tournament: int, id_profile: int, position: int):
    """
    Add a result for a completed tournament.
    Position is expressed as power of 2:
    - 0 = winner (2^0 = 1st place)
    - 1 = finalist (2^1 = top 2)
    - 2 = semifinalist (2^2 = top 4)
    - etc.
    """
    existing = db.query(TournamentPast).filter(
        TournamentPast.id_tournament == id_tournament,
        TournamentPast.id_profile == id_profile
    ).first()
    
    if existing:
        existing.position = position
        db.commit()
        return existing

    result = TournamentPast(
        id_tournament=id_tournament,
        id_profile=id_profile,
        position=position
    )
    db.add(result)
    db.commit()
    return result


def get_user_tournament_result(db: Session, id_tournament: int, id_profile: int):
    """Get user's result for a specific tournament."""
    return db.query(TournamentPast).filter(
        TournamentPast.id_tournament == id_tournament,
        TournamentPast.id_profile == id_profile
    ).first()


# ==========================================
# HELPER FUNCTIONS
# ==========================================

def position_to_rank_string(position: int) -> str:
    """
    Convert position (power of 2) to a human-readable rank.
    0 -> "1st" (winner)
    1 -> "Top 2"
    2 -> "Top 4"
    3 -> "Top 8"
    etc.
    """
    if position == 0:
        return "1st"
    rank = 2 ** position
    return f"Top {rank}"


def get_time_control_display(tournament_type: str) -> str:
    """
    Get display string for time control based on tournament type.
    Bullet=1min, Blitz=10min, Rapid=30min, Standard=1h
    """
    time_map = {
        "5": "5 min",
        "10": "10 min",
        "15": "15 min"
    }
    return time_map.get(tournament_type, f"{tournament_type} min")



def get_level_name_from_elo(elo_min: int) -> str:
    """
    Convert minimum ELO requirement to a level name.
    """
    if elo_min >= 2000:
        return "Grandmaster"
    elif elo_min >= 1500:
        return "Master"
    elif elo_min >= 1000:
        return "Advanced"
    elif elo_min >= 500:
        return "Intermediate"
    else:
        return "Beginner"
