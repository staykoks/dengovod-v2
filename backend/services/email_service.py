import os
import smtplib
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from email.mime.base import MIMEBase
from email import encoders
from datetime import datetime
import traceback

from extensions import db
from models import User, Transaction, Category
from routes.currencies import get_conversion_rate

# Reuse from utils
from utils.pdf_utils import CustomPDF, PDF_TRANSLATIONS

def send_smtp_email(to_email, subject, body_html, attachment_bytes=None, attachment_filename=None):
    """
    Sends an email using standard SMTP.
    If credentials are missing or incorrect, it falls back to printing mock logs 
    and returns a code to prevent application crashes.
    """
    smtp_server = os.environ.get('SMTP_SERVER') or os.environ.get('smtp_server') or 'smtp.gmail.com'
    smtp_server = smtp_server.strip().strip("'\"")
    
    port_val = os.environ.get('SMTP_PORT') or os.environ.get('smtp_port') or '587'
    try:
        smtp_port = int(str(port_val).strip().strip("'\""))
    except:
        smtp_port = 587
        
    smtp_user = os.environ.get('SMTP_USER') or os.environ.get('smtp_user')
    if smtp_user:
        smtp_user = smtp_user.strip().strip("'\"")
        
    smtp_password = os.environ.get('SMTP_PASSWORD') or os.environ.get('smtp_password')
    if smtp_password:
        smtp_password = smtp_password.strip().strip("'\"")

    if not smtp_user or not smtp_password:
        print("\n=== [SIMULATED EMAIL LOG] ===")
        print(f"Recipient: {to_email}")
        print(f"Subject: {subject}")
        print(f"Body snippet:\n{body_html[:500]}...")
        if attachment_bytes:
            print(f"Attached file: {attachment_filename} ({len(attachment_bytes)} bytes)")
        print("===============================\n")
        return False, "SMTP_UNCONFIGURED"

    try:
        msg = MIMEMultipart()
        msg['From'] = f"Dengovod <{smtp_user}>"
        msg['To'] = to_email
        msg['Subject'] = subject

        # Attach html body
        msg.attach(MIMEText(body_html, 'html'))

        # Attach PDF if existing
        if attachment_bytes and attachment_filename:
            part = MIMEBase('application', 'octet-stream')
            part.set_payload(attachment_bytes)
            encoders.encode_base64(part)
            part.add_header(
                'Content-Disposition',
                f'attachment; filename="{attachment_filename}"'
            )
            msg.attach(part)

        # SMTP Client Connection
        if smtp_port == 465:
            server = smtplib.SMTP_SSL(smtp_server, smtp_port, timeout=12)
        else:
            server = smtplib.SMTP(smtp_server, smtp_port, timeout=12)
            server.ehlo()
            server.starttls()
            server.ehlo()

        server.login(smtp_user, smtp_password)
        server.sendmail(smtp_user, to_email, msg.as_string())
        server.close()
        return True, "SUCCESS"
    except Exception as e:
        print(f"SMTP Error: {e}")
        traceback.print_exc()
        return False, str(e)

def send_verification_email(user_name, to_email, code):
    """
    Sends a beautifully structured bilingual confirmation code email.
    """
    subject = f"Деньговод | Код привязки почты {code} / Gmail Verification Code"
    
    html_body = f"""
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 550px; margin: 30px auto; padding: 30px; border: 1px solid #e2e8f0; border-radius: 12px; background-color: #ffffff; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.05);">
        <div style="text-align: center; margin-bottom: 25px;">
            <h2 style="color: #2563eb; margin: 0; font-size: 26px; font-weight: 800; letter-spacing: -0.5px;">Деньговод | Finance</h2>
            <p style="color: #64748b; font-size: 14px; margin: 5px 0 0 0;">Привязка электронной почты для отчётов</p>
        </div>
        
        <p style="font-size: 16px; color: #334155; line-height: 1.5; margin-bottom: 20px;">
            Здравствуйте, <strong>{user_name or 'Пользователь'}</strong>!
        </p>
        <p style="font-size: 15px; color: #334155; line-height: 1.5; margin-bottom: 24px;">
            Вы ввели этот адрес электронной почты на странице настроек уведомлений. 
            Введите шестизначный код безопасности, чтобы верифицировать e-mail и подключить ежемесячные отправки:
        </p>
        
        <div style="background-color: #f8fafc; border: 2px dashed #cbd5e1; padding: 20px; border-radius: 10px; text-align: center; font-size: 28px; font-weight: 800; letter-spacing: 5px; color: #1e3a8a; margin: 25px 0;">
            {code}
        </div>
        
        <p style="font-size: 14px; color: #64748b; line-height: 1.5; margin-top: 25px;">
            Код действителен для подтверждения вашего аккаунта. Если вы этого не делали, просто проигнорируйте это сообщение.
        </p>
        
        <div style="border-top: 1px solid #edf2f7; margin-top: 30px; padding-top: 20px; text-align: center; font-size: 12px; color: #94a3b8;">
            Регулярные персональные отчеты и финансовый контроль.<br>
            © {datetime.now().year} Dengovod Finance App.
        </div>
    </div>
    """
    return send_smtp_email(to_email, subject, html_body)

def send_financial_report_email(user_id, start_date=None, end_date=None, lang='ru'):
    """
    Generates a PDF report, computes the summary of income/expenses,
    renders a detailed HTML table of metrics, and sends it to the user's report email.
    """
    user = User.query.get(user_id)
    if not user or not user.report_email or not user.report_email_verified:
        return False, "EMAIL_NOT_BOUND_OR_VERIFIED"

    base_currency = user.base_currency or 'RUB'
    texts = PDF_TRANSLATIONS.get(lang, PDF_TRANSLATIONS['ru'])

    # Determine date range (default to current month if None)
    now = datetime.utcnow()
    if not start_date:
        # 1st of current month
        start_date = datetime(now.year, now.month, 1).strftime('%Y-%m-%d')
    if not end_date:
        next_month = now.month + 1 if now.month < 12 else 1
        next_year = now.year if now.month < 12 else now.year + 1
        end_date = datetime(next_year, next_month, 1).strftime('%Y-%m-%d')

    # Query Transactions
    query = Transaction.query.filter_by(user_id=user_id)
    if start_date:
        query = query.filter(Transaction.date >= start_date)
    if end_date:
        query = query.filter(Transaction.date <= end_date)
        
    transactions = query.order_by(Transaction.date.desc()).all()

    # Create CustomPDF
    pdf = CustomPDF(lang=lang)
    pdf.alias_nb_pages()
    pdf.add_page()
    
    if pdf.font_available:
        pdf.set_font('DejaVu', '', 10)
    else:
        pdf.set_font('Arial', '', 10)
    
    # Metadata in PDF
    pdf.cell(0, 10, pdf.clean_text(f"{texts['user']}: {user.name} ({user.email})"), 0, 1)
    pdf.cell(0, 10, pdf.clean_text(f"{texts['date']}: {datetime.now().strftime('%Y-%m-%d')}"), 0, 1)
    pdf.cell(0, 10, pdf.clean_text(f"{texts['period']}: {start_date} - {end_date}"), 0, 1)
    pdf.ln(5)
    
    # Header
    pdf.set_fill_color(240, 240, 240)
    col_widths = [30, 40, 20, 70, 30]
    headers_pdf = [texts['col_date'], texts['col_cat'], texts['col_type'], texts['col_desc'], f"{texts['col_sum']} ({base_currency})"]
    for i, h in enumerate(headers_pdf):
        pdf.cell(col_widths[i], 10, pdf.clean_text(h), 1, 0, 'C', 1)
    pdf.ln()
    
    if pdf.font_available:
        pdf.set_font('DejaVu', '', 9)
    else:
        pdf.set_font('Arial', '', 9)
    
    total_income = 0
    total_expense = 0
    rate_cache = {}
    
    category_summary = {}

    for t in transactions:
        amount = t.amount
        if t.currency != base_currency:
             k = f"{t.currency}_{base_currency}"
             if k not in rate_cache:
                 rate_cache[k] = get_conversion_rate(t.currency, base_currency)
             amount = t.amount * rate_cache[k]
        
        cat_name = t.category.name if t.category else 'Unknown'
        
        if t.type == 'income': 
            total_income += amount
        else: 
            total_expense += amount
            category_summary[cat_name] = category_summary.get(cat_name, 0) + amount
        
        desc = t.description or ''
        type_str = t.type
        if type_str in texts:
            type_str = texts[type_str]
        
        cat_name_enc = pdf.clean_text(cat_name)
        desc_enc = pdf.clean_text(desc)
        type_str_enc = pdf.clean_text(type_str)
        
        pdf.cell(30, 10, t.date.strftime('%Y-%m-%d'), 1)
        pdf.cell(40, 10, cat_name_enc[:20], 1)
        pdf.cell(20, 10, type_str_enc, 1)
        pdf.cell(70, 10, desc_enc[:35], 1)
        pdf.cell(30, 10, f"{amount:.2f}", 1, 1, 'R')

    pdf.ln(10)
    if pdf.font_available:
        pdf.set_font('DejaVu', '', 11)
    else:
        pdf.set_font('Arial', 'B', 11)
    
    pdf.cell(100, 10, pdf.clean_text(f"{texts['total_inc']}: {total_income:.2f} {base_currency}"), 0, 1)
    pdf.cell(100, 10, pdf.clean_text(f"{texts['total_exp']}: {total_expense:.2f} {base_currency}"), 0, 1)
    pdf.cell(100, 10, pdf.clean_text(f"{texts['net']}: {(total_income - total_expense):.2f} {base_currency}"), 0, 1)
    
    pdf_bytes = pdf.output()

    # Generate Rich Send Body
    net_balance = total_income - total_expense
    balance_color = "#16a34a" if net_balance >= 0 else "#dc2626"
    
    cat_rows = ""
    sorted_cats = sorted(category_summary.items(), key=lambda x: x[1], reverse=True)
    for cat, val in sorted_cats[:5]:
        width_percent = min(100, int((val / (total_expense or 1)) * 100))
        cat_rows += f"""
        <tr>
            <td style="padding: 6px 0; font-size: 14px; width: 40%; color: #475569;">{cat}</td>
            <td style="padding: 6px 0; width: 40%;">
                <div style="background-color: #cbd5e1; height: 8px; border-radius: 4px; overflow: hidden; max-width: 150px;">
                    <div style="background-color: #3b82f6; width: {width_percent}%; height: 8px;"></div>
                </div>
            </td>
            <td style="padding: 6px 0; text-align: right; font-size: 14px; font-weight: bold; width: 20%; color: #334155;">
                {val:.2f} {base_currency}
            </td>
        </tr>
        """
        
    if not cat_rows:
        cat_rows = "<tr><td colspan='3' style='padding: 10px 0; text-align: center; color: #94a3b8; font-size: 13px;'>Нет расходов за период</td></tr>"

    subject = f"Финансовый отчёт за период {start_date} - {end_date} / Dengovod Financial Report"
    
    email_body = f"""
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 600px; margin: 20px auto; padding: 30px; border: 1px solid #e2e8f0; border-radius: 16px; background-color: #ffffff; box-shadow: 0 4px 10px rgba(0,0,0,0.03);">
        <div style="border-bottom: 2px solid #3b82f6; padding-bottom: 20px; margin-bottom: 25px;">
            <h2 style="color: #1e3a8a; margin: 0; font-size: 24px; font-weight: 800;">Деньговод | Finance Report</h2>
            <p style="color: #64748b; font-size: 14px; margin: 4px 0 0 0;">Регулярный финансовый аналитический отчет</p>
        </div>
        
        <p style="font-size: 15px; color: #334155; line-height: 1.5;">
            Здравствуйте, <strong>{user.name or 'Пользователь'}</strong>!
        </p>
        <p style="font-size: 15px; color: #475569; line-height: 1.5;">
            Высылаем сводный отчет по активности вашего счета за период с <strong>{start_date}</strong> по <strong>{end_date}</strong>. 
            Полная аналитика с детальной таблицей прикреплена к этому письму в формате <strong>PDF</strong>.
        </p>
        
        <!-- Summary Card -->
        <div style="margin: 25px 0; background-color: #f8fafc; border: 1px solid #edf2f7; border-radius: 12px; padding: 22px;">
            <h3 style="color: #1e293b; font-size: 16px; margin-top: 0; margin-bottom: 15px; font-weight: 700;">Общие Финансовые Показатели</h3>
            <table style="width: 100%; border-collapse: collapse;">
                <tr>
                    <td style="padding: 10px 0; color: #64748b; font-size: 14px;">Общий доход:</td>
                    <td style="padding: 10px 0; text-align: right; font-weight: bold; font-size: 16px; color: #16a34a;">
                        +{total_income:.2f} {base_currency}
                    </td>
                </tr>
                <tr>
                    <td style="padding: 10px 0; color: #64748b; font-size: 14px;">Общий расход:</td>
                    <td style="padding: 10px 0; text-align: right; font-weight: bold; font-size: 16px; color: #dc2626;">
                        -{total_expense:.2f} {base_currency}
                    </td>
                </tr>
                <tr style="border-top: 1px solid #e2e8f0;">
                    <td style="padding: 14px 0 0 0; font-weight: bold; color: #1e293b; font-size: 15px;">Чистый баланс (Нетто):</td>
                    <td style="padding: 14px 0 0 0; text-align: right; font-weight: 800; font-size: 18px; color: {balance_color};">
                        {net_balance:.2f} {base_currency}
                    </td>
                </tr>
            </table>
        </div>

        <!-- Top categories -->
        <div style="margin: 25px 0;">
            <h3 style="color: #1e293b; font-size: 16px; margin-bottom: 12px; font-weight: 700;">Топ категорий расходов</h3>
            <table style="width: 100%; border-collapse: collapse;">
                {cat_rows}
            </table>
        </div>
        
        <p style="font-size: 14px; color: #64748b; line-height: 1.5; margin-top: 25px;">
            Вы получили это письмо, потому что в ваших настройках Деньговод включена функция рассылки отчетов. 
            Вы можете изменить или отключить её в любой момент на вкладке «Настройки» в приложении.
        </p>
        
        <div style="border-top: 1px solid #edf2f7; margin-top: 35px; padding-top: 20px; text-align: center; font-size: 12px; color: #94a3b8;">
            Ваш надежный помощник в мире финансовой свободы.<br>
            © {datetime.now().year} Dengovod Finance App.
        </div>
    </div>
    """

    filename = f"report_{start_date}_to_{end_date}.pdf"
    
    success, reason = send_smtp_email(
        user.report_email, 
        subject, 
        email_body, 
        attachment_bytes=pdf_bytes, 
        attachment_filename=filename
    )
    return success, reason
