import React from 'react';
import { Lock, Check } from 'phosphor-react';
import './LevelNode.css';
import { API_URL } from '../services/api';

export default function LevelNode({ level, status, isCurrent, onClick, orientation = 'right' }) {
    // status: 'LOCKED', 'OPEN', 'COMPLETED'
    // level: { number, type ('LESSON'|'BOSS'), id_level }

    const isBoss = level.type === 'BOSS';

    const [imgError, setImgError] = React.useState(false);

    let nodeClass = 'level-node';
    if (status === 'LOCKED') nodeClass += ' locked';
    if (status === 'COMPLETED') nodeClass += ' completed';
    if (isCurrent) nodeClass += ' current';
    if (isBoss) nodeClass += ' boss-node';

    return (
        <div className={`level-wrapper ${isCurrent ? 'current-wrapper' : ''}`} onClick={onClick}>
            {/* The Character (only if current) */}
            {isCurrent && (
                <div className="character-container animate-bounce">
                    {!imgError ? (
                        <img
                            src={orientation === 'left' ? "/assets/character_left.png" : "/assets/character.png"}
                            onError={() => setImgError(true)}
                            alt="Character"
                            className="character-img"
                        />
                    ) : (
                        <div className="character-fallback">♟️</div>
                    )}
                </div>
            )}

            {/* The 2.5D Block */}
            <div className={nodeClass}>
                {isBoss ? (
                    <div className="boss-container-inner" style={{ width: '100%', height: '100%', position: 'relative' }}>
                        {/* Platform */}
                        <img
                            src={status === 'COMPLETED' ? "/assets/boss_node_passed.png" : "/assets/boss_node.png"}
                            alt="Boss Platform"
                            className="boss-platform"
                        />
                        {/* Character */}
                        <img
                            src={`${API_URL}/assets/boss/${level.data?.name?.toLowerCase().replace(/ /g, '_') || 'dark_knight'}.png`}
                            onError={(e) => { e.target.style.display = 'none'; }}
                            alt="BOSS"
                            className="boss-character"
                        />
                    </div>
                ) : (
                    <div className="node-content">
                        {status === 'LOCKED' && <Lock size={20} weight="bold" />}

                        {status === 'COMPLETED' && (
                            <span className="level-number">{level.number}</span>
                        )}

                        {status === 'OPEN' && !isCurrent && (
                            <span className="level-number">{level.number}</span>
                        )}

                        {isCurrent && (
                            <span className="level-number">{level.number}</span>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
}
