import React, { useEffect, useState } from 'react';
import Markdown from 'react-markdown';
import { useParams, useNavigate } from 'react-router-dom';
import { getLevel, API_URL } from '../services/api';
import './IntroLevel.css';
import { CaretLeft } from 'phosphor-react';

const IntroLevel = () => {
    const { id } = useParams();
    const navigate = useNavigate();
    const [level, setLevel] = useState(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        // Use optimized endpoint to fetch single level
        getLevel(id)
            .then(res => {
                setLevel(res.data);
                setLoading(false);
            })
            .catch(err => {
                console.error(err);
                setLoading(false);
            });
    }, [id]);

    if (loading) return <div className="loading-container">Loading...</div>;
    if (!level) return <div className="intro-container">Level not found</div>;

    const handleStart = () => {
        if (level.type === 'LESSON') {
            navigate(`/lesson/${level.data?.id || id}`);
        } else {
            navigate(`/boss/${id}`);
        }
    };

    const isBoss = level.type === 'BOSS';

    return (
        <div className={`intro-page ${isBoss ? 'boss-mode-container' : ''}`}>

            {/* Header: Modified for Boss */}
            <header className={`page-header`}>
                <div className="intro-header-row">
                    <button className={`header-back-btn`} onClick={() => navigate('/')}>
                        <CaretLeft size={24} weight="regular" color="currentColor" />
                    </button>
                    {!isBoss && (
                        <div className="level-badge">
                            LESSON #{level.number}
                        </div>
                    )}
                    {isBoss && (
                        <h1 className="badge">BOSS FIGHT!</h1>
                    )}
                </div>
            </header>

            <div className={`intro-content-container animate-slide-up`}>
                <div className={`intro-image-container ${isBoss ? 'boss-image-container' : ''}`}>
                    <img
                        src={
                            level.image
                                ? (level.image.startsWith('http') ? level.image : `${API_URL}/${level.image.replace(/^\//, '')}`)
                                : (isBoss
                                    ? `${API_URL}/assets/boss/${level.name.toLowerCase().replace(/\s+/g, '_')}_shield.png`
                                    : '/assets/images/default_shield.png')
                        }
                        alt={level.name}
                        onError={(e) => {
                            // Fallback logic
                            const target = e.target;
                            if (isBoss) {
                                // If the specific name fallback fails, try a generic one, but prevent infinite loop
                                if (!target.src.includes('generic_shield.png')) {
                                    target.src = `${API_URL}/assets/boss/generic_shield.png`;
                                }
                            } else {
                                target.src = 'https://placehold.co/200x200?text=ChessToria';
                            }
                        }}
                    />
                </div>

                <div className="intro-text-section">
                    <h1 className="intro-title">{level.name}</h1>
                    <div className="intro-description">
                        <Markdown>
                            {isBoss
                                ? `${level.name} challenges you!\n\nProve your strategy!\n\n**You have 3 lives.** Wrong moves cost a life!\n\n${level.description ? level.description : ''}`
                                : (level.description || "Prepare yourself for the challenges ahead.")
                            }
                        </Markdown>
                    </div>
                </div>
            </div>

            <div className={`footer-action`}>
                <button
                    className={"btn-cta"}
                    onClick={handleStart}
                >
                    {isBoss ? 'Start battle' : 'Start Lesson'}
                </button>
            </div>
        </div>
    );
};

export default IntroLevel;
