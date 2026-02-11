from sqlalchemy.orm import Session
from database import Profile, EloHistory, TournamentPast, TournamentBooked
from sqlalchemy import desc
from datetime import datetime


def get_profile(db: Session, id_profile: int):
    return db.query(Profile).filter(Profile.id_profile == id_profile).first()


def get_profiles(db: Session):
    return db.query(Profile).all()


def get_profile_by_username(db: Session, username: str):
    return db.query(Profile).filter(Profile.username == username).first()


def create_profile(db: Session, username: str, password: str, checkpoint: int = 0, 
                   nationality: str = None, elo: int = 200, elo_timestamp: datetime = None):
    """Create a new profile."""
    if elo is None:
        elo = 200
        
    db_profile = Profile(
        username=username, 
        password=password, 
        checkpoint=checkpoint,
        nationality=nationality
    )
    db.add(db_profile)
    db.commit()
    db.refresh(db_profile)
    
    # Log initial ELO
    # Default timestamp is UTC now as per model definition
    history = EloHistory(id_profile=db_profile.id_profile, elo=elo)
    if elo_timestamp:
        history.timestamp = elo_timestamp
    db.add(history)
         
    db.commit()
    db.refresh(db_profile)
    return db_profile


def update_profile_info(db: Session, id_profile: int, nationality: str = None, 
                        elo: int = None, elo_timestamp: datetime = None):
    """Update profile info."""
    db_profile = get_profile(db, id_profile)
    if db_profile:
        if nationality is not None:
            db_profile.nationality = nationality
        if elo is not None:
            # Log history instead of updating attribute
            history = EloHistory(id_profile=id_profile, elo=elo)
            if elo_timestamp:
                history.timestamp = elo_timestamp
            db.add(history)
            
        db.commit()
        db.refresh(db_profile)
    return db_profile


def add_elo_entry(db: Session, id_profile: int, elo: int, timestamp: datetime = None):
    """Add a specific elo history entry."""
    history = EloHistory(id_profile=id_profile, elo=elo)
    if timestamp:
        history.timestamp = timestamp
    db.add(history)
    db.commit()
    return history


def get_elo_history(db: Session, id_profile: int):
    return db.query(EloHistory).filter(EloHistory.id_profile == id_profile).order_by(EloHistory.timestamp).all()


def get_profile_current_elo(db: Session, id_profile: int):
    """Get the latest ELO from history."""
    last_entry = db.query(EloHistory).filter(EloHistory.id_profile == id_profile).order_by(desc(EloHistory.timestamp)).first()
    if last_entry:
        return last_entry.elo
    return 200 # Default if no history found


def remove_profile(db: Session, id_profile: int):
    db_profile = get_profile(db, id_profile)
    if db_profile:
        # Manually delete related records if not handled by cascade
        db.query(EloHistory).filter(EloHistory.id_profile == id_profile).delete()
        db.query(TournamentBooked).filter(TournamentBooked.id_profile == id_profile).delete()
        db.query(TournamentPast).filter(TournamentPast.id_profile == id_profile).delete()
        
        db.delete(db_profile)
        db.commit()
    return db_profile


def update_profile_checkpoint(db: Session, id_profile: int, checkpoint: int):
    db_profile = get_profile(db, id_profile)
    if db_profile:
        db_profile.checkpoint = checkpoint
        db.commit()
        db.refresh(db_profile)
    return db_profile




