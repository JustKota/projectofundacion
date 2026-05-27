import os, glob

files = glob.glob('*.html')
old_footer = """                <div class="col-md-4 mb-3">
                    <h5>Contacto</h5>
                    <p>Email: info@semillasdeoro.org<br>Teléfono: +123 456 7890</p>
                </div>"""
new_footer = """                <div class="col-md-4 mb-3">
                    <h5>Contacto</h5>
                    <p>Email: info@semillasdeoro.org<br>Teléfono: +123 456 7890</p>
                    <div class="mt-2">
                        <a href="#" class="me-2 text-white" style="text-decoration: underline;">Facebook</a>
                        <a href="#" class="me-2 text-white" style="text-decoration: underline;">Instagram</a>
                        <a href="#" class="text-white" style="text-decoration: underline;">YouTube</a>
                    </div>
                </div>"""

for f in files:
    with open(f, 'r', encoding='utf-8') as file:
        content = file.read()
    content = content.replace(old_footer, new_footer)
    with open(f, 'w', encoding='utf-8') as file:
        file.write(content)
print('Updated footers')
