#!/bin/sh

# Wait for DB to be fully ready
echo "Waiting for PostgreSQL..."
sleep 3

# Ensure static folder exists and is writable
mkdir -p /app/static
chmod 777 /app/static

# Download Unicode Font for PDF (DejaVuSans) if not exists
if [ ! -f "/app/static/DejaVuSans.ttf" ]; then
    echo "Downloading font for PDF..."
    # Using curl with L flag to follow redirects
    curl -L -o /app/static/DejaVuSans.ttf https://github.com/dejavu-fonts/dejavu-fonts/raw/master/ttf/DejaVuSans.ttf
    chmod 644 /app/static/DejaVuSans.ttf
else
    echo "Font already exists."
fi

# Initialize migrations folder if not exists
if [ ! -d "migrations" ]; then
    echo "Initializing migrations..."
    flask db init
fi

# Attempt to generate a migration for any schema changes
echo "Generating migrations..."
flask db migrate -m "Schema update"

# Apply migrations
echo "Applying migrations..."
flask db upgrade

# Start Gunicorn
echo "Starting Server..."
exec gunicorn --bind 0.0.0.0:5000 "app:create_app()"
