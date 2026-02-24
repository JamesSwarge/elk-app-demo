import './globals.css';

export const metadata = {
    title: 'ELK Microservices Dashboard',
    description: 'Production-grade microservices monitoring with ELK Stack',
};

export default function RootLayout({ children }) {
    return (
        <html lang="en">
            <head>
                <link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&display=swap" rel="stylesheet" />
            </head>
            <body>{children}</body>
        </html>
    );
}
