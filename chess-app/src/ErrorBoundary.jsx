import React from 'react';

class ErrorBoundary extends React.Component {
    constructor(props) {
        super(props);
        this.state = { hasError: false, error: null, errorInfo: null };
    }

    static getDerivedStateFromError(error) {
        return { hasError: true };
    }

    componentDidCatch(error, errorInfo) {
        this.setState({ error, errorInfo });
        console.error("Uncaught error:", error, errorInfo);
    }

    render() {
        if (this.state.hasError) {
            return (
                <div style={{
                    padding: '2rem',
                    color: '#ffcccc',
                    backgroundColor: 'rgba(50, 0, 0, 0.9)',
                    position: 'absolute',
                    top: '50%',
                    left: '50%',
                    transform: 'translate(-50%, -50%)',
                    borderRadius: '16px',
                    maxWidth: '80%',
                    maxHeight: '80%',
                    overflow: 'auto',
                    border: '1px solid red',
                    boxShadow: '0 0 20px rgba(0,0,0,0.5)'
                }}>
                    <h2>⚠️ Errore Rilevato</h2>
                    <p>C'è stato un problema nel caricamento della scacchiera:</p>
                    <pre style={{
                        whiteSpace: 'pre-wrap',
                        backgroundColor: 'rgba(0,0,0,0.3)',
                        padding: '1rem',
                        borderRadius: '8px',
                        fontFamily: 'monospace'
                    }}>
                        {this.state.error && this.state.error.toString()}
                    </pre>
                    <p>Dettagli tecnici:</p>
                    <pre style={{ fontSize: '0.8em' }}>
                        {this.state.errorInfo && this.state.errorInfo.componentStack}
                    </pre>
                </div>
            );
        }

        return this.props.children;
    }
}

export default ErrorBoundary;
