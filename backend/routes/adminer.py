from flask import Blueprint, request, jsonify
from extensions import db
from sqlalchemy import inspect, text

adminer_bp = Blueprint('adminer', __name__)

@adminer_bp.route('/tables', methods=['GET'])
def get_tables():
    try:
        inspector = inspect(db.engine)
        table_names = inspector.get_table_names()
        tables = []
        for name in table_names:
            pk_cols = []
            columns = []
            for col in inspector.get_columns(name):
                columns.append({
                    "name": col["name"],
                    "type": str(col["type"]),
                    "nullable": col["nullable"],
                    "primary_key": col.get("primary_key", False)
                })
                if col.get("primary_key", False):
                    pk_cols.append(col["name"])
            
            # Row count
            row_count = 0
            try:
                with db.engine.connect() as conn:
                    result = conn.execute(text(f"SELECT COUNT(*) FROM \"{name}\""))
                    row_count = result.scalar()
            except Exception:
                try:
                    with db.engine.connect() as conn_fb:
                        result = conn_fb.execute(text(f"SELECT COUNT(*) FROM {name}"))
                        row_count = result.scalar()
                except Exception as e_row:
                    row_count = -1
                
            tables.append({
                "name": name,
                "columns": columns,
                "primary_keys": pk_cols,
                "row_count": row_count
            })
        return jsonify(tables), 200
    except Exception as e:
        return jsonify({"msg": "Error retrieving tables", "error": str(e)}), 500

@adminer_bp.route('/tables/<table_name>', methods=['GET'])
def get_table_rows(table_name):
    try:
        inspector = inspect(db.engine)
        if table_name not in inspector.get_table_names():
            return jsonify({"msg": "Table not found"}), 404
            
        columns = [col["name"] for col in inspector.get_columns(table_name)]
        pk_cols = [col["name"] for col in inspector.get_columns(table_name) if col.get("primary_key", False)]
        
        page = request.args.get('page', 1, type=int)
        limit = request.args.get('limit', 50, type=int)
        offset = (page - 1) * limit
        
        with db.engine.connect() as conn:
            order_by_col = pk_cols[0] if pk_cols else (columns[0] if columns else None)
            order_by_sql = f"ORDER BY \"{order_by_col}\"" if order_by_col else ""
            
            query_sql = f"SELECT * FROM \"{table_name}\" {order_by_sql} LIMIT {limit} OFFSET {offset}"
            try:
                res_rows = conn.execute(text(query_sql))
            except Exception:
                order_by_sql_fb = f"ORDER BY {order_by_col}" if order_by_col else ""
                query_sql_fb = f"SELECT * FROM {table_name} {order_by_sql_fb} LIMIT {limit} OFFSET {offset}"
                res_rows = conn.execute(text(query_sql_fb))
            
            rows = []
            for r in res_rows:
                mapped_row = {}
                for idx, col_name in enumerate(columns):
                    val = r[idx]
                    if hasattr(val, 'isoformat'):
                        val = val.isoformat()
                    mapped_row[col_name] = val
                rows.append(mapped_row)
                
            try:
                res_total = conn.execute(text(f"SELECT COUNT(*) FROM \"{table_name}\""))
                total_count = res_total.scalar()
            except Exception:
                res_total = conn.execute(text(f"SELECT COUNT(*) FROM {table_name}"))
                total_count = res_total.scalar()
            
        return jsonify({
            "table": table_name,
            "columns": columns,
            "primary_keys": pk_cols,
            "rows": rows,
            "total_count": total_count,
            "page": page,
            "limit": limit
        }), 200
    except Exception as e:
        return jsonify({"msg": f"Error reading table {table_name}", "error": str(e)}), 500

@adminer_bp.route('/tables/<table_name>', methods=['POST'])
def insert_row(table_name):
    try:
        inspector = inspect(db.engine)
        if table_name not in inspector.get_table_names():
            return jsonify({"msg": "Table not found"}), 404
            
        data = request.json
        if not data:
            return jsonify({"msg": "No data provided"}), 400
            
        columns_info = inspector.get_columns(table_name)
        insertable_cols = []
        bind_vals = {}
        
        for col in columns_info:
            col_name = col["name"]
            if col.get("primary_key", False) and col_name not in data:
                continue
            if col_name in data:
                insertable_cols.append(col_name)
                # Cast empty elements to None for nullability
                val = data[col_name]
                if val == "":
                    val = None
                bind_vals[col_name] = val
                
        if not insertable_cols:
            return jsonify({"msg": "No insertable columns found in data"}), 400
            
        cols_sql = ", ".join([f"\"{c}\"" for c in insertable_cols])
        vals_sql = ", ".join([f":{col_name}" for col_name in insertable_cols])
        
        sql = f"INSERT INTO \"{table_name}\" ({cols_sql}) VALUES ({vals_sql})"
        
        with db.engine.connect() as conn:
            try:
                conn.execute(text(sql), bind_vals)
                conn.commit()
            except Exception:
                cols_sql_fb = ", ".join(insertable_cols)
                sql_fb = f"INSERT INTO {table_name} ({cols_sql_fb}) VALUES ({vals_sql})"
                conn.execute(text(sql_fb), bind_vals)
                conn.commit()
            
        return jsonify({"msg": "Row inserted successfully"}), 201
    except Exception as e:
        return jsonify({"msg": "Error inserting row", "error": str(e)}), 500

@adminer_bp.route('/tables/<table_name>/update', methods=['POST'])
def update_row(table_name):
    try:
        inspector = inspect(db.engine)
        if table_name not in inspector.get_table_names():
            return jsonify({"msg": "Table not found"}), 404
            
        data = request.json
        if not data or "where" not in data or "values" not in data:
            return jsonify({"msg": "Invalid body. Must contain 'where' and 'values'"}), 400
            
        where_conds = data["where"]
        update_vals = data["values"]
        
        if not where_conds or not update_vals:
            return jsonify({"msg": "Both 'where' conditions and 'values' are required"}), 400
            
        set_parts = []
        bind_vals = {}
        for col_name, val in update_vals.items():
            set_parts.append(f"\"{col_name}\" = :val_{col_name}")
            if val == "":
                val = None
            bind_vals[f"val_{col_name}"] = val
            
        where_parts = []
        for col_name, val in where_conds.items():
            where_parts.append(f"\"{col_name}\" = :where_{col_name}")
            bind_vals[f"where_{col_name}"] = val
            
        sql = f"UPDATE \"{table_name}\" SET {', '.join(set_parts)} WHERE {' AND '.join(where_parts)}"
        
        with db.engine.connect() as conn:
            try:
                conn.execute(text(sql), bind_vals)
                conn.commit()
            except Exception:
                # FB unquoted
                set_parts_fb = []
                for col_name, val in update_vals.items():
                    set_parts_fb.append(f"{col_name} = :val_{col_name}")
                where_parts_fb = []
                for col_name, val in where_conds.items():
                    where_parts_fb.append(f"{col_name} = :where_{col_name}")
                sql_fb = f"UPDATE {table_name} SET {', '.join(set_parts_fb)} WHERE {' AND '.join(where_parts_fb)}"
                conn.execute(text(sql_fb), bind_vals)
                conn.commit()
            
        return jsonify({"msg": "Row updated successfully"}), 200
    except Exception as e:
        return jsonify({"msg": "Error updating row", "error": str(e)}), 500

@adminer_bp.route('/tables/<table_name>/delete', methods=['POST'])
def delete_row(table_name):
    try:
        inspector = inspect(db.engine)
        if table_name not in inspector.get_table_names():
            return jsonify({"msg": "Table not found"}), 404
            
        data = request.json
        if not data or "where" not in data:
            return jsonify({"msg": "Invalid body. Must contain 'where'"}), 400
            
        where_conds = data["where"]
        if not where_conds:
            return jsonify({"msg": "'where' conditions are required"}), 400
            
        where_parts = []
        bind_vals = {}
        for col_name, val in where_conds.items():
            where_parts.append(f"\"{col_name}\" = :where_{col_name}")
            bind_vals[f"where_{col_name}"] = val
            
        sql = f"DELETE FROM \"{table_name}\" WHERE {' AND '.join(where_parts)}"
        
        with db.engine.connect() as conn:
            try:
                conn.execute(text(sql), bind_vals)
                conn.commit()
            except Exception:
                where_parts_fb = []
                for col_name, val in where_conds.items():
                    where_parts_fb.append(f"{col_name} = :where_{col_name}")
                sql_fb = f"DELETE FROM {table_name} WHERE {' AND '.join(where_parts_fb)}"
                conn.execute(text(sql_fb), bind_vals)
                conn.commit()
            
        return jsonify({"msg": "Row deleted successfully"}), 200
    except Exception as e:
        return jsonify({"msg": "Error deleting row", "error": str(e)}), 500

@adminer_bp.route('/query', methods=['POST'])
def run_query():
    try:
        data = request.json
        if not data or "sql" not in data:
            return jsonify({"msg": "SQL query is required"}), 400
            
        sql_query = data["sql"].strip()
        if not sql_query:
            return jsonify({"msg": "Empty SQL query"}), 400
            
        with db.engine.connect() as conn:
            result = conn.execute(text(sql_query))
            
            if result.returns_rows:
                columns = list(result.keys())
                rows = []
                for row_data in result:
                    mapped_row = {}
                    for idx, col in enumerate(columns):
                        val = row_data[idx]
                        if hasattr(val, 'isoformat'):
                            val = val.isoformat()
                        mapped_row[col] = val
                    rows.append(mapped_row)
                conn.commit()
                return jsonify({
                    "returns_rows": True,
                    "columns": columns,
                    "rows": rows,
                    "row_count": len(rows)
                }), 200
            else:
                conn.commit()
                return jsonify({
                    "returns_rows": False,
                    "row_count": result.rowcount
                }), 200
    except Exception as e:
        try:
            db.session.rollback()
        except Exception:
            pass
        return jsonify({"msg": "SQL execution failed", "error": str(e)}), 400
