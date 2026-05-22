import React, { useEffect, useState } from 'react';
import api from '../api/axios';
import { useSettingsStore } from '../store/settingsStore';
import { useAlertStore } from '../store/alertStore';
import { 
  Database, Table, Play, Plus, Edit2, Trash2, 
  ChevronLeft, ChevronRight, AlertTriangle, CheckCircle, Code 
} from 'lucide-react';

interface SQLColumn {
  name: string;
  type: string;
  nullable: boolean;
  primary_key: boolean;
}

interface SQLTable {
  name: string;
  columns: SQLColumn[];
  primary_keys: string[];
  row_count: number;
}

const Adminer = () => {
  const { language } = useSettingsStore();
  const { alert: customAlert, confirm: customConfirm } = useAlertStore();
  
  // States
  const [tables, setTables] = useState<SQLTable[]>([]);
  const [selectedTable, setSelectedTable] = useState<string>('');
  const [columns, setColumns] = useState<SQLColumn[]>([]);
  const [rows, setRows] = useState<any[]>([]);
  const [pkeys, setPkeys] = useState<string[]>([]);
  const [totalRows, setTotalRows] = useState<number>(0);
  const [page, setPage] = useState<number>(1);
  const [limit] = useState<number>(20);
  
  // SQL Workspace
  const [sqlQuery, setSqlQuery] = useState<string>('SELECT * FROM "user";');
  const [queryResult, setQueryResult] = useState<any>(null);
  const [queryError, setQueryError] = useState<string>('');
  const [activeTab, setActiveTab] = useState<'browse' | 'sql'>('browse');

  // Modal State for adding/editing row
  const [showModal, setShowModal] = useState<boolean>(false);
  const [modalMode, setModalMode] = useState<'create' | 'edit'>('create');
  const [formData, setFormData] = useState<any>({});
  const [editingWhere, setEditingWhere] = useState<any>({}); // Where conditions for update

  // Fetch Tables
  const fetchTables = async () => {
    try {
      const res = await api.get('/adminer/tables');
      setTables(res.data);
    } catch (err: any) {
      console.error(err);
      customAlert(
        language === 'ru' 
          ? "Не удалось загрузить структуру базы данных: " + (err.response?.data?.msg || err.message)
          : "Failed to load database structure: " + (err.response?.data?.msg || err.message)
      );
    }
  };

  // Fetch Table Rows
  const fetchTableRows = async (tableName: string, currentPage: number = 1) => {
    try {
      const res = await api.get(`/adminer/tables/${tableName}`, {
        params: { page: currentPage, limit }
      });
      setColumns(res.data.columns.map((c: string) => {
        // Retrieve type detail from the tables state if possible
        const tbl = tables.find(t => t.name === tableName);
        const colDef = tbl?.columns.find(col => col.name === c);
        return colDef || { name: c, type: 'String', nullable: true, primary_key: false };
      }));
      setRows(res.data.rows);
      setPkeys(res.data.primary_keys);
      setTotalRows(res.data.total_count);
      setPage(currentPage);
    } catch (err: any) {
      console.error(err);
      customAlert(
        language === 'ru'
          ? "Не удалось прочитать строки таблицы: " + (err.response?.data?.msg || err.message)
          : "Failed to read table rows: " + (err.response?.data?.msg || err.message)
      );
    }
  };

  useEffect(() => {
    fetchTables();
  }, []);

  useEffect(() => {
    if (selectedTable) {
      fetchTableRows(selectedTable, 1);
    }
  }, [selectedTable]);

  // Execute SQL Query
  const handleExecuteQuery = async () => {
    setQueryError('');
    setQueryResult(null);
    try {
      const res = await api.post('/adminer/query', { sql: sqlQuery });
      setQueryResult(res.data);
      // Refresh list of tables in case modifications were done
      fetchTables();
    } catch (err: any) {
      setQueryError(err.response?.data?.error || err.response?.data?.msg || err.message);
    }
  };

  // Insert or Update Row Submit
  const handleSaveRow = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (modalMode === 'create') {
        await api.post(`/adminer/tables/${selectedTable}`, formData);
      } else {
        await api.post(`/adminer/tables/${selectedTable}/update`, {
          where: editingWhere,
          values: formData
        });
      }
      setShowModal(false);
      fetchTables();
      fetchTableRows(selectedTable, page);
    } catch (err: any) {
      console.error(err);
      customAlert(
        language === 'ru'
          ? "Ошибка сохранения записи: " + (err.response?.data?.msg || err.message)
          : "Error saving record: " + (err.response?.data?.msg || err.message)
      );
    }
  };

  // Prepare for inserting
  const handleAddClick = () => {
    const emptyForm: any = {};
    columns.forEach(col => {
      emptyForm[col.name] = '';
    });
    setFormData(emptyForm);
    setModalMode('create');
    setShowModal(true);
  };

  // Prepare for editing
  const handleEditClick = (row: any) => {
    const pkWhere: any = {};
    const valuesForm: any = {};
    columns.forEach(col => {
      if (pkeys.includes(col.name)) {
        pkWhere[col.name] = row[col.name];
      }
      valuesForm[col.name] = row[col.name] ?? '';
    });
    setEditingWhere(pkWhere);
    setFormData(valuesForm);
    setModalMode('edit');
    setShowModal(true);
  };

  // Delete row
  const handleDeleteClick = async (row: any) => {
    const pkWhere: any = {};
    pkeys.forEach(pk => {
      pkWhere[pk] = row[pk];
    });
    const confirmMsg = language === 'ru' 
      ? `Вы действительно хотите удалить эту запись из таблицы "${selectedTable}"?`
      : `Are you sure you want to delete this record from table "${selectedTable}"?`;
    
    const count = Object.keys(pkWhere).length;
    if (count === 0) {
      customAlert(
        language === 'ru' 
          ? "Невозможно удалить: У таблицы нет первичного ключа для идентификации строки." 
          : "Cannot delete: This table does not have a primary key defined."
      );
      return;
    }

    const confirmed = await customConfirm(confirmMsg);
    if (!confirmed) return;

    try {
      await api.post(`/adminer/tables/${selectedTable}/delete`, { where: pkWhere });
      fetchTables();
      fetchTableRows(selectedTable, page);
    } catch (err: any) {
      console.error(err);
      customAlert(
        language === 'ru'
          ? "Не удалось удалить запись: " + (err.response?.data?.msg || err.message)
          : "Failed to delete row: " + (err.response?.data?.msg || err.message)
      );
    }
  };

  const handleInputChange = (colName: string, val: string) => {
    setFormData({
      ...formData,
      [colName]: val
    });
  };

  return (
    <div className="flex flex-col h-full space-y-4">
      
      {/* Header Panel */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between bg-white dark:bg-gray-800 p-4 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 rounded-lg">
            <Database size={24} />
          </div>
          <div>
            <h2 className="text-xl font-bold text-gray-900 dark:text-white">Управление Базой Данных</h2>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              {language === 'ru' 
                ? 'Редактор и навигатор по базе данных' 
                : 'Interactive database browser and editing terminal'}
            </p>
          </div>
        </div>
        
        {/* Navigation Tabs */}
        <div className="flex bg-gray-100 dark:bg-gray-900 rounded-lg p-1.5 self-start md:self-center">
          <button
            onClick={() => setActiveTab('browse')}
            className={`flex items-center gap-2 px-4 py-1.5 rounded-md text-xs font-semibold transition-all ${
              activeTab === 'browse'
                ? 'bg-white dark:bg-gray-800 shadow-sm text-gray-900 dark:text-white'
                : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white'
            }`}
          >
            <Table size={14} />
            {language === 'ru' ? 'Таблицы' : 'Browse Tables'}
          </button>
          <button
            onClick={() => setActiveTab('sql')}
            className={`flex items-center gap-2 px-4 py-1.5 rounded-md text-xs font-semibold transition-all ${
              activeTab === 'sql'
                ? 'bg-white dark:bg-gray-800 shadow-sm text-gray-900 dark:text-white'
                : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white'
            }`}
          >
            <Code size={14} />
            {language === 'ru' ? 'SQL Консоль' : 'SQL Console'}
          </button>
        </div>
      </div>

      {/* Main Workspace Layout */}
      {activeTab === 'browse' ? (
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 flex-1 min-h-[450px]">
          
          {/* Tables Sidebar */}
          <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm overflow-hidden flex flex-col h-full lg:col-span-1 max-h-[600px] lg:max-h-none">
            <div className="p-4 border-b border-gray-100 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-800/50 flex justify-between items-center">
              <span className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                {language === 'ru' ? 'Таблицы системы' : 'Database Tables'}
              </span>
              <span className="bg-indigo-100 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-400 text-[10px] font-bold px-2 py-0.5 rounded-full">
                {tables.length}
              </span>
            </div>
            <div className="p-2 space-y-1 overflow-y-auto flex-1">
              {tables.map(tbl => (
                <button
                  key={tbl.name}
                  onClick={() => setSelectedTable(tbl.name)}
                  className={`w-full flex justify-between items-center px-3 py-2.5 rounded-lg text-left text-sm font-medium transition-all ${
                    selectedTable === tbl.name
                      ? 'bg-indigo-50 dark:bg-indigo-950/30 text-indigo-600 dark:text-indigo-400 border border-indigo-100 dark:border-indigo-900/30'
                      : 'text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700/50 border border-transparent'
                  }`}
                >
                  <div className="flex items-center gap-2 truncate">
                    <Table size={16} className={selectedTable === tbl.name ? 'text-indigo-500' : 'text-gray-400'} />
                    <span className="truncate">{tbl.name}</span>
                  </div>
                  <span className="text-[11px] font-mono text-gray-400 dark:text-gray-500">
                    {tbl.row_count === -1 ? '?' : tbl.row_count}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Table Content Browser */}
          <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm overflow-hidden flex flex-col h-full lg:col-span-3 min-h-[400px]">
            {selectedTable ? (
              <div className="flex flex-col h-full">
                {/* Active Table Details Toolbar */}
                <div className="p-4 border-b border-gray-100 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-800/50 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <h3 className="font-bold text-gray-900 dark:text-white text-base">{selectedTable}</h3>
                    <span className="text-xs text-gray-400 font-mono">
                      (PK: {pkeys.join(', ') || 'none'})
                    </span>
                  </div>
                  
                  <button
                    onClick={handleAddClick}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-medium text-xs rounded-lg transition shadow-sm"
                  >
                    <Plus size={14} />
                    {language === 'ru' ? 'Добавить строку' : 'Insert Row'}
                  </button>
                </div>

                {/* Table Schema / Layout Browser */}
                <div className="flex-1 overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[700px]">
                    <thead>
                      <tr className="border-b border-gray-100 dark:border-gray-700 bg-gray-50/30 dark:bg-gray-800/30">
                        <th className="p-4 text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider w-[100px]">
                          {language === 'ru' ? 'Действия' : 'Actions'}
                        </th>
                        {columns.map(col => (
                          <th key={col.name} className="p-4 text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                            <div className="flex flex-col">
                              <span className="text-gray-900 dark:text-white font-semibold">
                                {col.name} {col.primary_key && '🔑'}
                              </span>
                              <span className="text-[10px] text-gray-400 font-mono font-normal">
                                {col.type}
                              </span>
                            </div>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
                      {rows.map((row, rIdx) => (
                        <tr key={rIdx} className="hover:bg-gray-50 dark:hover:bg-gray-700/50 transition duration-150">
                          <td className="p-4 flex items-center gap-2">
                            <button
                              onClick={() => handleEditClick(row)}
                              className="p-1 hover:bg-amber-100 dark:hover:bg-amber-900/30 text-amber-600 dark:text-amber-400 rounded transition"
                              title={language === 'ru' ? 'Редактировать' : 'Edit row'}
                            >
                              <Edit2 size={13} />
                            </button>
                            <button
                              onClick={() => handleDeleteClick(row)}
                              className="p-1 hover:bg-red-100 dark:hover:bg-red-900/30 text-red-600 dark:text-red-400 rounded transition"
                              title={language === 'ru' ? 'Удалить' : 'Delete row'}
                            >
                              <Trash2 size={13} />
                            </button>
                          </td>
                          {columns.map(col => (
                            <td key={col.name} className="p-4 text-sm text-gray-700 dark:text-gray-200 truncate max-w-[200px]" title={String(row[col.name] ?? 'NULL')}>
                              {row[col.name] === null ? (
                                <span className="text-xs italic text-gray-400">NULL</span>
                              ) : (
                                String(row[col.name])
                              )}
                            </td>
                          ))}
                        </tr>
                      ))}
                      {rows.length === 0 && (
                        <tr>
                          <td colSpan={columns.length + 1} className="p-8 text-center text-sm text-gray-400 italic">
                            {language === 'ru' ? 'В этой таблице нет записей' : 'No records exist in this table'}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Pagination Controls */}
                {totalRows > limit && (
                  <div className="p-4 border-t border-gray-100 dark:border-gray-700 flex justify-between items-center bg-gray-50/20 dark:bg-gray-800/20 text-xs">
                    <span className="text-gray-550 dark:text-gray-400">
                      {language === 'ru' 
                        ? `Показаны записи ${(page - 1) * limit + 1} - ${Math.min(page * limit, totalRows)} из ${totalRows}`
                        : `Showing ${(page - 1) * limit + 1} - ${Math.min(page * limit, totalRows)} of ${totalRows}`}
                    </span>
                    <div className="flex gap-2">
                      <button
                        onClick={() => fetchTableRows(selectedTable, page - 1)}
                        disabled={page === 1}
                        className="p-1.5 border border-gray-200 dark:border-gray-600 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 disabled:opacity-40"
                      >
                        <ChevronLeft size={16} />
                      </button>
                      <button
                        onClick={() => fetchTableRows(selectedTable, page + 1)}
                        disabled={page * limit >= totalRows}
                        className="p-1.5 border border-gray-200 dark:border-gray-600 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 disabled:opacity-40"
                      >
                        <ChevronRight size={16} />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex-1 flex flex-col justify-center items-center text-center p-8 text-gray-400 space-y-3">
                <Database size={48} className="text-gray-300 dark:text-gray-700 animate-pulse" />
                <div>
                  <h4 className="font-semibold text-gray-800 dark:text-gray-200 text-sm">
                    {language === 'ru' ? 'Выберите таблицу для просмотра' : 'No Table Selected'}
                  </h4>
                  <p className="text-xs max-w-xs mx-auto text-gray-400 mt-1">
                    {language === 'ru' 
                      ? 'Выберите любую таблицу из левой панели, чтобы увидеть её столбцы, структуру и содержащиеся данные.' 
                      : 'Select any database table from the left sidebar to view columns, metadata, and perform actions.'}
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* SQL Console Tab */
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm overflow-hidden flex flex-col h-full min-h-[450px]">
          <div className="p-4 border-b border-gray-100 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-800/50 flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">SQL Workbench</span>
            <button
              onClick={handleExecuteQuery}
              className="flex items-center gap-1.5 px-4 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs rounded-lg transition shadow-sm"
            >
              <Play size={12} className="fill-current" />
              {language === 'ru' ? 'Выполнить (Run)' : 'Execute'}
            </button>
          </div>
          <div className="p-4 flex flex-col space-y-4">
            <div>
              <label className="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1.5 uppercase">
                {language === 'ru' ? 'Введите SQL-инструкцию' : 'SQL Command Editor'}
              </label>
              <textarea
                value={sqlQuery}
                onChange={e => setSqlQuery(e.target.value)}
                className="w-full p-4 font-mono text-sm bg-gray-900 border border-gray-800 rounded-xl text-green-400 h-36 focus:ring-1 focus:ring-indigo-500 outline-none leading-relaxed"
                placeholder="Type raw SELECT, UPDATE or DELETE queries..."
              />
            </div>

            {/* Success and Error Indicators */}
            {queryError && (
              <div className="p-4 bg-red-50 dark:bg-red-950/20 text-red-700 dark:text-red-400 rounded-xl border border-red-150 dark:border-red-900/30 text-sm flex gap-2.5">
                <AlertTriangle size={18} className="shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold block">{language === 'ru' ? 'Ошибка SQL' : 'SQL Error'}</span>
                  <pre className="mt-1 text-xs font-mono whitespace-pre-wrap">{queryError}</pre>
                </div>
              </div>
            )}

            {queryResult && (
              <div className="space-y-3">
                <div className="p-3 bg-emerald-50 dark:bg-emerald-950/20 text-emerald-700 dark:text-emerald-400 rounded-xl border border-emerald-150 dark:border-emerald-950/30 text-sm flex gap-2.5 items-center">
                  <CheckCircle size={18} className="shrink-0" />
                  <span>
                    {language === 'ru'
                      ? `Запрос успешно выполнен. Затронуто/возвращено строк: ${queryResult.row_count}`
                      : `Query executed successfully. Rows affected/returned: ${queryResult.row_count}`}
                  </span>
                </div>

                {queryResult.returns_rows && queryResult.rows && queryResult.rows.length > 0 && (
                  <div className="border border-gray-100 dark:border-gray-700 rounded-xl overflow-hidden overflow-x-auto max-h-[300px]">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-gray-100 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-800/50">
                          {queryResult.columns.map((col: string, i: number) => (
                            <th key={i} className="p-3 font-mono text-xs font-bold text-gray-600 dark:text-gray-300">
                              {col}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
                        {queryResult.rows.map((row: any, rIdx: number) => (
                          <tr key={rIdx} className="hover:bg-gray-50 dark:hover:bg-gray-700/50 transition duration-100">
                            {queryResult.columns.map((col: string, cIdx: number) => (
                              <td key={cIdx} className="p-3 text-sm text-gray-700 dark:text-gray-200">
                                {row[col] === null ? (
                                  <span className="text-xs italic text-gray-400">NULL</span>
                                ) : (
                                  String(row[col])
                                )}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Row Insert/Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4 backdrop-blur-sm animate-fade-in">
          <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-150 dark:border-gray-700 shadow-xl max-w-md w-full overflow-hidden">
            <div className="p-5 border-b border-gray-100 dark:border-gray-700 flex justify-between items-center bg-gray-50/50 dark:bg-gray-800/50">
              <h3 className="font-bold text-gray-900 dark:text-white text-base">
                {modalMode === 'create'
                  ? (language === 'ru' ? `Добавить запись в ${selectedTable}` : `Insert row in ${selectedTable}`)
                  : (language === 'ru' ? `Редактировать запись в ${selectedTable}` : `Edit row in ${selectedTable}`)}
              </h3>
              <button
                onClick={() => setShowModal(false)}
                className="text-gray-400 hover:text-gray-600 dark:hover:text-white text-lg font-bold"
              >
                &times;
              </button>
            </div>
            <form onSubmit={handleSaveRow} className="p-5 space-y-4 max-h-[450px] overflow-y-auto">
              {columns.map(col => {
                const isPk = pkeys.includes(col.name);
                const isAutoPk = isPk && modalMode === 'create';
                
                return (
                  <div key={col.name}>
                    <label className="block text-sm font-semibold text-gray-700 dark:text-gray-300 mb-1">
                      {col.name} {col.primary_key && '🔑'}
                      {col.nullable ? '' : ' *'}
                    </label>
                    {isAutoPk ? (
                      <input
                        disabled
                        placeholder="AUTOINCREMENT / VALUE WILL AUTOFILL"
                        className="w-full p-2.5 border border-gray-200 dark:border-gray-600 rounded-xl bg-gray-50 dark:bg-gray-750 text-xs italic text-gray-400 dark:text-gray-500"
                      />
                    ) : (
                      <input
                        value={formData[col.name] ?? ''}
                        disabled={isPk && modalMode === 'edit'} // Don't let edit primary key value identification
                        onChange={e => handleInputChange(col.name, e.target.value)}
                        className={`w-full p-2.5 border border-gray-200 dark:border-gray-600 rounded-xl bg-white dark:bg-gray-700 text-gray-900 dark:text-white text-sm focus:outline-none focus:ring-1 focus:ring-indigo-500`}
                        required={!col.nullable && !isPk}
                      />
                    )}
                    <span className="text-[10px] text-gray-400 mt-0.5 block font-mono">
                      Type: {col.type} | Nullable: {String(col.nullable)}
                    </span>
                  </div>
                );
              })}
              <div className="flex gap-3 justify-end pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 border border-gray-200 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300 rounded-xl font-medium text-xs transition"
                >
                  {language === 'ru' ? 'Отмена' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-medium text-xs transition shadow-sm"
                >
                  {language === 'ru' ? 'Сохранить' : 'Save Record'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default Adminer;
