import React, { useState, useEffect } from 'react';
import { Smartphone } from 'lucide-react';
import { motion } from 'framer-motion';

export default function MobileGuard({ children }) {
    const [isMobile, setIsMobile] = useState(true);

    useEffect(() => {
        const checkMobile = () => {
            // Using 768px as standard tablet/mobile breakpoint
            setIsMobile(window.innerWidth <= 768);
        };

        // Initial check
        checkMobile();

        // Listen for resize
        window.addEventListener('resize', checkMobile);
        return () => window.removeEventListener('resize', checkMobile);
    }, []);

    if (!isMobile) {
        return (
            <div style={{
                position: 'fixed',
                top: 0,
                left: 0,
                width: '100vw',
                height: '100vh',
                backgroundColor: 'var(--bg-app)',
                zIndex: 9999,
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'center',
                alignItems: 'center',
                padding: '2rem',
                textAlign: 'center'
            }}>
                <motion.div
                    initial={{ scale: 0.8, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ type: "spring", bounce: 0.5 }}
                    style={{
                        padding: '3rem',
                        background: 'white',
                        borderRadius: '24px',
                        boxShadow: 'var(--shadow-float)',
                        maxWidth: '500px',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: '1.5rem'
                    }}
                >
                    <div style={{
                        background: '#EEF2FF',
                        padding: '1.5rem',
                        borderRadius: '50%',
                        color: 'var(--primary)'
                    }}>
                        <Smartphone size={48} strokeWidth={1.5} />
                    </div>

                    <h1 style={{
                        fontSize: '1.8rem',
                        color: 'var(--text-main)',
                        fontWeight: 700
                    }}>
                        Mobile Only
                    </h1>

                    <p style={{
                        fontSize: '1.1rem',
                        color: 'var(--text-light)',
                        lineHeight: 1.6
                    }}>
                        This application is developed for mobile only. Other modes are not currently supported.
                    </p>

                    <div style={{
                        marginTop: '1rem',
                        padding: '0.75rem 1.5rem',
                        background: '#F8FAFC',
                        borderRadius: '12px',
                        fontSize: '0.9rem',
                        color: '#64748B',
                        border: '1px solid #E2E8F0'
                    }}>
                        Resize the window or open on smartphone
                    </div>
                </motion.div>
            </div>
        );
    }

    return children;
}
