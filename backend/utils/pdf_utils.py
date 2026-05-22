import os
from flask import current_app
from fpdf import FPDF

# Dictionary for PDF translations
PDF_TRANSLATIONS = {
    'en': {
        'title': 'Financial Report',
        'page': 'Page',
        'user': 'User',
        'date': 'Date',
        'period': 'Period',
        'col_date': 'Date',
        'col_cat': 'Category',
        'col_type': 'Type',
        'col_desc': 'Description',
        'col_sum': 'Sum',
        'total_inc': 'Total Income',
        'total_exp': 'Total Expenses',
        'net': 'Net Balance',
        'income': 'Income',
        'expense': 'Expense'
    },
    'ru': {
        'title': 'Финансовый отчет',
        'page': 'Страница',
        'user': 'Пользователь',
        'date': 'Дата',
        'period': 'Период',
        'col_date': 'Дата',
        'col_cat': 'Категория',
        'col_type': 'Тип',
        'col_desc': 'Описание',
        'col_sum': 'Сумма',
        'total_inc': 'Общий доход',
        'total_exp': 'Общий расход',
        'net': 'Нетто баланс',
        'income': 'Доход',
        'expense': 'Расход'
    }
}

def transliterate_cyrillic(text):
    if not text:
        return ""
    char_map = {
        'а': 'a', 'б': 'b', 'в': 'v', 'г': 'g', 'д': 'd', 'е': 'e', 'ё': 'yo', 'ж': 'zh',
        'з': 'z', 'и': 'i', 'й': 'y', 'к': 'k', 'л': 'l', 'м': 'm', 'н': 'n', 'о': 'o',
        'п': 'p', 'р': 'r', 'с': 's', 'т': 't', 'у': 'u', 'ф': 'f', 'х': 'kh', 'ц': 'ts',
        'ч': 'ch', 'ш': 'sh', 'щ': 'shch', 'ъ': '', 'ы': 'y', 'ь': '', 'э': 'e', 'ю': 'yu',
        'я': 'ya',
        'А': 'A', 'Б': 'B', 'В': 'V', 'Г': 'G', 'Д': 'D', 'Е': 'E', 'Ё': 'Yo', 'Ж': 'Zh',
        'З': 'Z', 'И': 'I', 'Й': 'Y', 'К': 'K', 'Л': 'L', 'М': 'M', 'Н': 'N', 'О': 'O',
        'П': 'P', 'Р': 'R', 'С': 'S', 'Т': 'T', 'У': 'U', 'Ф': 'F', 'Х': 'Kh', 'Ц': 'Ts',
        'Ч': 'Ch', 'Ш': 'Sh', 'Щ': 'Shch', 'Ъ': '', 'Ы': 'Y', 'Ь': '', 'Э': 'E', 'Ю': 'Yu',
        'Я': 'Ya'
    }
    return "".join(char_map.get(c, c) for c in text)

class CustomPDF(FPDF):
    def __init__(self, lang='en', *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.lang = lang
        self.texts = PDF_TRANSLATIONS.get(lang, PDF_TRANSLATIONS['en'])
        
        # Load font immediately
        font_path = os.path.join(current_app.root_path, 'static', 'NotoSans-Regular.ttf')
        
        if not os.path.exists(font_path):
            try:
                os.makedirs(os.path.dirname(font_path), exist_ok=True)
                import urllib.request
                url = "https://raw.githubusercontent.com/openmaptiles/fonts/master/noto-sans/NotoSans-Regular.ttf"
                urllib.request.urlretrieve(url, font_path)
            except Exception as e:
                try:
                    import requests
                    resp = requests.get("https://raw.githubusercontent.com/openmaptiles/fonts/master/noto-sans/NotoSans-Regular.ttf", timeout=15)
                    if resp.status_code == 200:
                        with open(font_path, 'wb') as f:
                            f.write(resp.content)
                except Exception as e2:
                    pass

        if os.path.exists(font_path):
            self.add_font("DejaVu", fname=font_path)
            self.font_available = True
        else:
            self.font_available = False

    def clean_text(self, text):
        if not text:
            return ""
        if not self.font_available:
            return transliterate_cyrillic(text).encode('latin-1', 'replace').decode('latin-1')
        return text

    def header(self):
        if self.font_available:
            self.set_font("DejaVu", size=14)
        else:
            self.set_font('Arial', 'B', 14)
            
        self.cell(0, 10, self.clean_text(self.texts['title']), 0, 1, 'C')
        self.ln(5)

    def footer(self):
        self.set_y(-15)
        if self.font_available:
            self.set_font('DejaVu', '', 8)
        else:
            self.set_font('Arial', 'I', 8)
        self.cell(0, 10, self.clean_text(f"{self.texts['page']} " + str(self.page_no()) + '/{nb}'), 0, 0, 'C')
