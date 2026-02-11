import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Users, Clock, Trophy, Sword, Medal, CalendarBlank, Lock, Play } from 'phosphor-react';

/**
 * TournamentCard component for displaying tournament information.
 * Props:
 * - t: tournament object from API
 * - type: 'upcoming' | 'mine' | 'past'
 * - onJoin: callback for subscribing (upcoming)
 * - onLeave: callback for unsubscribing (mine)
 * - userElo: current user's ELO rating (optional, for lock check)
 */
export default function TournamentCard({ t, type, onJoin, onLeave, userElo = 0 }) {
    const [imageError, setImageError] = useState(false);
    const navigate = useNavigate();

    // Use Flask server URL for images
    const API_URL = `http://${window.location.hostname}:5000`;

    // Fallback Icon logic
    let FallbackIcon = Sword;
    if (t.image_path && t.image_path.includes('trophy')) FallbackIcon = Trophy;

    // Construct Image URL - image_path now includes .png extension
    const imageName = t.image_path?.endsWith('.png') ? t.image_path : `${t.image_path}.png`;
    const imageUrl = `${API_URL}/assets/tournaments/${imageName}`;

    // Format Date
    const dateObj = new Date(t.start_date);
    const dateStr = dateObj.toLocaleDateString() + ' - ' + dateObj.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    // Check if tournament is completed
    const isCompleted = t.status === 'concluso' || t.status === 'COMPLETED';

    // Check if user meets ELO requirements
    const meetsEloRequirement = userElo >= (t.elo_min || 0);
    const isFull = t.current_players >= (t.total_players || t.n_players);
    const isLocked = !meetsEloRequirement;

    // Helper: Convert position (power of 2) to rank display
    const getRankDisplay = () => {
        if (t.user_rank) return t.user_rank; // If backend already provides formatted rank
        if (t.user_position === undefined || t.user_position === null) return null;

        // Position is power of 2: 0=winner, 1=top2, 2=top4, etc.
        if (t.user_position === 0) return 'Winner';
        const rank = Math.pow(2, t.user_position);
        return `Top ${rank}`;
    };

    const rankDisplay = getRankDisplay();
    const isWinner = t.user_position === 0 || t.user_rank === 'Winner' || t.user_rank === '1st';

    // Status mapping for display
    const getStatusForButtons = () => {
        if (t.status === 'prenotabile') return 'UPCOMING';
        if (t.status === 'attivo') return 'ONGOING';
        if (t.status === 'concluso') return 'COMPLETED';
        return t.status;
    };

    const displayStatus = getStatusForButtons();

    // Format tournament type with time
    const getTypeWithTime = () => {
        return t.time_control || `${t.type} min`;
    };

    return (
        <div className={`tournament-card ${isLocked && type === 'upcoming' ? 'locked' : ''}`}>
            {/* Header Badges */}
            <div className="badges-container">
                {/* Only show player count for non-completed tournaments */}
                {!isCompleted && (
                    <div className="card-badge">
                        <Users size={12} weight="fill" />
                        {t.current_players}/{t.total_players || t.n_players}
                    </div>
                )}

                {/* Show rank badge for past tournaments */}
                {type === 'past' && rankDisplay && (
                    <div className={`card-badge rank-badge ${isWinner ? 'rank-gold' :
                        t.user_position === 1 ? 'rank-silver' :
                            t.user_position === 2 ? 'rank-bronze' : 'rank-default'
                        }`}>
                        {isWinner && <Trophy size={14} weight="fill" />}
                        {t.user_position === 1 && <Medal size={14} weight="fill" />}
                        {t.user_position === 2 && <Medal size={14} weight="fill" />}
                        {t.user_position > 2 && <span className="rank-hash">#</span>}
                        <span className="rank-value">{rankDisplay}</span>
                    </div>
                )}

                {/* Show lock icon for tournaments user can't join */}
                {type === 'upcoming' && isLocked && (
                    <div className="card-badge lock-badge" title={`Requires ${t.elo_min}+ ELO`}>
                        <Lock size={12} weight="fill" />
                    </div>
                )}
            </div>

            <div className="card-content">
                {/* Image / Icon */}
                <div className="card-icon-box">
                    {!imageError && t.image_path ? (
                        <img
                            src={imageUrl}
                            alt={t.name}
                            className="card-image"
                            onError={(e) => {
                                console.error("Image load failed:", imageUrl);
                                setImageError(true);
                            }}
                        />
                    ) : (
                        <FallbackIcon size={32} weight="duotone" color="#64748B" />
                    )}
                </div>

                <div className="card-details">
                    <h3 className="card-title">{t.name}</h3>
                    <div className="card-subtitle">
                        {(t.level_name || 'Open').toUpperCase()}
                        {t.elo_min > 0 && <span className="elo-badge"> ({t.elo_min}+ ELO)</span>}
                    </div>

                    <div className="card-meta">
                        {/* Type with time control */}
                        <div className="meta-item">
                            <Clock size={12} />
                            <span>{getTypeWithTime()}</span>
                        </div>
                        <div className="meta-item">
                            <CalendarBlank size={12} />
                            <span>{dateStr}</span>
                        </div>
                    </div>
                </div>
            </div>

            {/* Action Button */}
            <div className="card-actions">
                {type === 'upcoming' && (
                    <button
                        onClick={() => {
                            if (isLocked) {
                                onJoin(t.id_tournament, false, true); // Pass isLocked flag
                                return;
                            }
                            onJoin(t.id_tournament, isFull);
                        }}
                        className={`btn-subscribe ${isFull ? 'disabled' : ''} ${isLocked ? 'locked' : ''}`}
                        disabled={isLocked}
                        title={isLocked ? `Requires ${t.elo_min}+ ELO to join` : ''}
                    >
                        {isLocked ? (
                            <>
                                <Lock size={14} weight="bold" />
                                Locked
                            </>
                        ) : (
                            'Subscribe'
                        )}
                    </button>
                )}

                {type === 'mine' && (
                    <>
                        {displayStatus === 'UPCOMING' || t.status === 'prenotabile' ? (
                            <button
                                onClick={() => onLeave(t.id_tournament)}
                                className="btn-unsubscribe"
                            >
                                Unsubscribe
                            </button>
                        ) : (
                            <button
                                onClick={() => navigate(`/tournament/${t.id_tournament}/play`)}
                                className="btn-play"
                            >
                                <Play size={16} weight="fill" />
                                ENTER
                            </button>
                        )}
                    </>
                )}

                {/* No button for past tournaments - rank badge is enough */}
            </div>
        </div>
    );
}
