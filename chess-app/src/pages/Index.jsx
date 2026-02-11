import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getLevels } from '../services/api';
import { CaretLeft, Info, Lock, Play, MagnifyingGlass, SortAscending, TextAa, ListNumbers } from 'phosphor-react';
import InfoModal from '../components/InfoModal';
import './Index.css';

import ReactMarkdown from 'react-markdown';

const ItemInfoModal = ({ isOpen, onClose, content }) => {
    if (!isOpen) return null;
    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal-content glass" onClick={e => e.stopPropagation()}>
                <h3 className="modal-title">Info</h3>
                <div className="modal-text markdown-content">
                    <ReactMarkdown>{content}</ReactMarkdown>
                </div>
                <button className="btn-primary" onClick={onClose}>Close</button>
            </div>
        </div>
    );
};

export default function Index() {
    const navigate = useNavigate();
    const [levels, setLevels] = useState([]);
    const [loading, setLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState('');
    const [sortOrder, setSortOrder] = useState('number'); // 'number' or 'alpha'

    // Page Info Modal (Global)
    const [showPageInfo, setShowPageInfo] = useState(false);

    const [showSkipBoss, setShowSkipBoss] = useState(false);
    const [selectedBossLevel, setSelectedBossLevel] = useState(null);

    // Item Info Modal (Specific)
    const [itemInfoContent, setItemInfoContent] = useState(null);

    // User Session
    const userString = localStorage.getItem('user');
    const user = userString ? JSON.parse(userString) : null;
    const userCheckpoint = user?.checkpoint || 1;

    useEffect(() => {
        if (!user) {
            navigate('/login');
            return;
        }

        getLevels()
            .then(res => {
                // Sort ascending (1 to N) as per Index Sketch
                const sorted = res.data.sort((a, b) => a.number - b.number);
                setLevels(sorted);
                setLoading(false);
            })
            .catch(err => {
                console.error("Error fetching levels", err);
                setLoading(false);
            });
    }, [user?.id_profile, navigate]);

    const handleLevelClick = (level) => {
        // Case: Boss Level Locked -> Offer Skip
        if (level.number > userCheckpoint && level.type === 'BOSS') {
            setSelectedBossLevel(level);
            setShowSkipBoss(true);
            return;
        }

        // Case: Locked Normal Level -> Do nothing
        if (level.number > userCheckpoint) return;

        navigate(`/level/${level.id_level}/intro`);
    };

    const confirmSkipBoss = () => {
        if (selectedBossLevel) {
            navigate(`/level/${selectedBossLevel.id_level}/intro`);
            setShowSkipBoss(false);
        }
    };

    const handleItemInfo = (e, level) => {
        e.stopPropagation();
        const typeText = level.type === 'BOSS' ? 'Boss Battle' : 'Interactive Lesson';
        const description = level.description || `This is level ${level.number}.`;
        setItemInfoContent(`${typeText}: ${description}`);
    };

    const toggleSort = () => {
        setSortOrder(prev => prev === 'number' ? 'alpha' : 'number');
    };

    const filteredLevels = levels.filter(l => {
        const query = searchQuery.toLowerCase();
        return (
            l.name.toLowerCase().includes(query) ||
            (l.description && l.description.toLowerCase().includes(query))
        );
    });

    const sortedLevels = [...filteredLevels].sort((a, b) => {
        if (sortOrder === 'alpha') {
            return a.name.localeCompare(b.name);
        }
        return a.number - b.number;
    });

    if (loading) return <div className="loading-container">Loading...</div>;

    return (
        <div className="index-page">
            <header className="page-header">
                <div className="header-top-row">
                    <button className="icon-btn-back" onClick={() => navigate('/')}>
                        <CaretLeft size={24} />
                    </button>
                    <h1 className="app-title">Index</h1>
                    <button className="icon-btn-info" onClick={() => setShowPageInfo(true)}>
                        <Info size={24} />
                    </button>
                </div>
            </header>

            <div className="search-container">
                <div className="search-row">
                    <div className="search-bar">
                        <MagnifyingGlass size={20} className="search-icon" />
                        <input
                            type="text"
                            placeholder="Search title or description..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                        />
                    </div>
                    <button className="icon-btn-sort" onClick={toggleSort}>
                        {sortOrder === 'number' ? <TextAa size={24} /> : <ListNumbers size={24} />}
                    </button>
                </div>
            </div>

            <div className="index-list-container">
                {sortedLevels.map((level) => {
                    const isLocked = level.number > userCheckpoint;
                    const isCurrent = level.number === userCheckpoint;
                    const isBoss = level.type === 'BOSS';

                    // Determine Button State
                    let buttonText = 'Replay';
                    let buttonClass = 'btn-replay';
                    let showLockIcon = false;

                    if (isLocked) {
                        if (isBoss) {
                            buttonText = 'Skip';
                            buttonClass = 'btn-skip'; // New style needed? Or reuse secondary
                        } else {
                            showLockIcon = true;
                        }
                    } else if (isCurrent) {
                        buttonText = 'Play';
                        buttonClass = 'btn-play'; // Highlight this one
                    }

                    // For the list item click handler:
                    // Only clickable if NOT locked OR if it is a Locked Boss (for skip)
                    const isClickable = !isLocked || isBoss;

                    return (
                        <div
                            key={level.id_level}
                            className={`index-item ${isLocked && !isBoss ? 'locked' : ''} ${isBoss ? 'boss-item' : ''}`}
                            onClick={() => isClickable && handleLevelClick(level)}
                        >
                            <div className="item-number-block">
                                {isLocked && !isBoss ? <Lock size={20} weight="fill" /> : level.number}
                            </div>

                            <div className="item-details">
                                <div className="item-title-row">
                                    <span className="item-title">{level.name}</span>
                                    <button
                                        className="btn-item-info"
                                        onClick={(e) => handleItemInfo(e, level)}
                                    >
                                        <Info size={18} weight="bold" />
                                    </button>
                                </div>
                            </div>

                            <div className="item-action">
                                {showLockIcon ? (
                                    <span className="status-text locked-text">Locked</span>
                                ) : (
                                    <button className={`${buttonClass} action-btn`}>
                                        {buttonText}
                                    </button>
                                )}
                            </div>
                        </div>
                    );
                })}
            </div>

            {/* Global Page Info */}
            <InfoModal isOpen={showPageInfo} onClose={() => setShowPageInfo(false)} title="Library of Wisdom">
                <h3><ListNumbers size={24} color="#4F46E5" weight="duotone" /> Index Guide</h3>
                <div className="step-list">
                    <div className="step-item">
                        <div className="step-number">1</div>
                        <div className="step-content">
                            <h4>The Archives</h4>
                            <p>
                                This is the complete collection of all chess stories. Revisit your favorite legends anytime!
                            </p>
                        </div>
                    </div>

                    <div className="step-item">
                        <div className="step-number">2</div>
                        <div className="step-content">
                            <h4>Find Stories</h4>
                            <p>
                                Looking for a specific tale? Use the <strong>Search Bar</strong> to find exactly what you need.
                            </p>
                        </div>
                    </div>

                    <div className="step-item">
                        <div className="step-number">3</div>
                        <div className="step-content">
                            <h4>Mastery</h4>
                            <p>
                                Want to perfect your skills? Tap <strong>Replay</strong> to practice a lesson again!
                            </p>
                        </div>
                    </div>
                </div>
            </InfoModal>

            {/* Item Specific Info */}
            <ItemInfoModal
                isOpen={!!itemInfoContent}
                onClose={() => setItemInfoContent(null)}
                content={itemInfoContent}
            />

            {/* Skip Boss Confirmation Modal */}
            {showSkipBoss && (
                <div className="modal-overlay">
                    <div className="modal-content glass" style={{ textAlign: 'center' }}>
                        <h2 className="modal-title" style={{ color: '#ef4444' }}>Challenge Boss?</h2>
                        <p className="modal-text">
                            You haven't finished previous lessons. <br />
                            Are you sure you want to skip ahead?
                        </p>
                        <div style={{ display: 'flex', gap: '1rem', justifyContent: 'center' }}>
                            <button
                                className="btn-replay"
                                onClick={() => setShowSkipBoss(false)}
                                style={{ border: '1px solid #ccc' }}
                            >
                                Cancel
                            </button>
                            <button
                                className="btn-primary"
                                onClick={confirmSkipBoss}
                                style={{ background: '#ef4444', border: 'none' }}
                            >
                                Fight!
                            </button>
                        </div>
                    </div>
                </div>
            )}        </div>
    );
}
