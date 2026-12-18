import '../pages/Auth.css';

/** The centred card used by the pages that work without signing in. */
const AuthCard = ({ title, error, onSubmit, children }) => (
    <div className="auth-wrapper">
        <div className="auth-inner">
            <form onSubmit={onSubmit}>
                <h3>{title}</h3>
                {error && <p role="alert" style={{ color: 'red', marginBottom: '10px' }}>{error}</p>}
                {children}
            </form>
        </div>
    </div>
);

export default AuthCard;
