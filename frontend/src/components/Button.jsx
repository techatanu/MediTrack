import './Button.css';

const Button = ({ children, variant = 'primary', size = 'medium', className = '', type = 'button', ...props }) => {
    return (
        <button type={type} className={`btn btn-${variant} btn-${size} ${className}`} {...props}>
            {children}
        </button>
    );
};

export default Button;
