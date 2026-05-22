FROM python:3.11-slim

WORKDIR /app

# Копируем зависимости
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Копируем остальной код
COPY . .

# Даем права на выполнение скрипту входа
RUN chmod +x entrypoint.sh

EXPOSE 5000

CMD ["./entrypoint.sh"]