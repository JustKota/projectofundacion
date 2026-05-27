import glob

files = glob.glob('*.html')
old_nav = """                    <li class="nav-item">
                        <a class="nav-link" href="contacto.html">Contacto</a>
                    </li>"""
new_nav = """                    <li class="nav-item">
                        <a class="nav-link" href="galeria.php">Galería</a>
                    </li>
                    <li class="nav-item">
                        <a class="nav-link" href="contacto.html">Contacto</a>
                    </li>"""

for f in files:
    with open(f, 'r', encoding='utf-8') as file:
        content = file.read()
    if 'galeria.php' not in content:
        content = content.replace(old_nav, new_nav)
        with open(f, 'w', encoding='utf-8') as file:
            file.write(content)
print('Menús actualizados con la Galería')
