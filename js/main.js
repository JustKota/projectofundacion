// Main JavaScript for Iglesia y Fundación Semillas de Oro

document.addEventListener('DOMContentLoaded', function() {
    // Code to run after the DOM is loaded
    console.log('Sitio web cargado correctamente.');
    
    // Highlight active link in navbar
    const currentLocation = location.pathname.split('/').pop();
    const navLinks = document.querySelectorAll('.nav-link');
    
    navLinks.forEach(link => {
        const linkPath = link.getAttribute('href');
        if (linkPath === currentLocation || (currentLocation === '' && linkPath === 'index.html')) {
            link.classList.add('active');
        }
    });
});
