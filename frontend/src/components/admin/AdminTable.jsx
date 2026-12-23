import { Children, cloneElement, isValidElement, useState } from 'react'
import AdminConfirmDialog from './AdminConfirmDialog.jsx'
import AdminModal from './AdminModal.jsx'
import AdminKeyboardShortcuts from './AdminKeyboardShortcuts.jsx'
import { downloadAdminData } from '../../utils/adminTableData.js'
import './admin-table.css'

function textContent(node) {
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (!isValidElement(node)) return ''
  return Children.toArray(node.props.children).map(textContent).join(' ')
}

export default function AdminTable({ tableId, records = [], selectionScopeRows, allowSelection = true, bulkActions = [], onBulkComplete, exportRows, exportFormats = ['json', 'csv'], disabled = false, scopeKey, onExportError, onView, onEdit, onCreate, formId, runBatch, children, ...props }) {
  const [hidden, setHidden] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(`admin-table-columns:${tableId}`) || '[]')
      return Array.isArray(saved) ? saved.filter(Number.isInteger) : []
    } catch { return [] }
  })
  const [selection, setSelection] = useState({ scope: '', ids: [] })
  const [pendingAction, setPendingAction] = useState(null)
  const [busy, setBusy] = useState(false)
  const [results, setResults] = useState(null)
  const [reason, setReason] = useState('')
  const [exporting, setExporting] = useState(false)
  const scope = JSON.stringify([scopeKey, (selectionScopeRows || records).map((row) => String(row._id))])
  if (selection.scope !== scope) setSelection({ scope, ids: [] })
  const selected = allowSelection && selection.scope === scope ? selection.ids : []
  const recordIds = new Set(records.map(record => String(record._id)))
  const selectedIds = new Set(selected)
  const selectedRecords = records.filter((record) => selectedIds.has(String(record._id)))
  const selectable = allowSelection && records.length > 0
  const sections = Children.toArray(children)
  const head = sections.find((section) => section.type === 'thead')
  const headerRow = Children.toArray(head?.props.children).find((row) => row.type === 'tr')
  const columns = Children.toArray(headerRow?.props.children)
  const optional = columns.map((column, index) => ({ index, label: textContent(column) })).filter(({ index }) => index !== 0 && index !== columns.length - 1)
  const hiddenColumns = hidden.filter((index) => optional.some((column) => column.index === index))
  const select = (ids) => setSelection({ scope, ids })
  const actions = bulkActions.map(action => {
    const rows = action.eligible ? selectedRecords.filter(action.eligible) : selectedRecords
    return {
      ...action,
      records: rows,
      label: action.selectionLabel?.(rows.length, selectedRecords.length) ?? action.label,
      confirmation: action.confirmationText?.(rows.length, selectedRecords.length),
    }
  })
  const openAction = (action) => {
    if (!action.records.length || disabled || busy) return
    setReason('')
    setPendingAction(action)
  }
  const setColumn = (index, show) => {
    const next = show ? hidden.filter((value) => value !== index) : [...hidden, index]
    setHidden(next)
    try { localStorage.setItem(`admin-table-columns:${tableId}`, JSON.stringify(next)) } catch { /* Storage may be disabled. */ }
  }

  const executeBulk = async () => {
    if (busy || !pendingAction || (pendingAction.reasonRequired && !reason.trim())) return
    setBusy(true)
    const report = []
    // Sequential requests preserve existing per-record authorization, auditing and rate limits.
    if (runBatch) {
      for (let offset = 0; offset < pendingAction.records.length; offset += 15) {
        const batch = pendingAction.records.slice(offset, offset + 15)
        try {
          report.push(...await runBatch(batch, pendingAction.key, reason.trim()))
        } catch (error) {
          report.push(...batch.map((record) => ({ id: String(record._id), name: record.title || record.name || String(record._id), success: false, message: error.message })))
        }
      }
    } else for (const record of pendingAction.records) {
      try {
        await pendingAction.run(record, reason.trim())
        report.push({ id: String(record._id), name: record.name || record.fullName || record.company_name || record.title || record.code || String(record._id), success: true })
      } catch (error) {
        report.push({ id: String(record._id), name: record.name || record.fullName || record.company_name || record.title || record.code || String(record._id), success: false, message: error.message })
      }
    }
    try { await onBulkComplete?.(report) } catch (error) {
      report.push({ id: 'refresh', name: 'Tải lại danh sách', success: false, message: error.message })
    }
    setSelection((current) => ({ ...current, ids: [] }))
    setBusy(false)
    setPendingAction(null)
    setResults(report)
  }

  const transformRow = (row, header = false) => {
    if (!isValidElement(row) || row.type !== 'tr') return row
    const cells = Children.toArray(row.props.children)
    if (cells.some((cell) => cell.props?.colSpan)) {
      return cloneElement(row, {}, cells.map((cell) => cloneElement(cell, { colSpan: columns.length - hiddenColumns.length + (selectable ? 1 : 0) })))
    }
    const id = String(row.key)
    const canSelect = recordIds.has(id)
    return cloneElement(row, {}, [
      selectable && (header
        ? <th className="admin-table-check-cell" key="selection"><input type="checkbox" aria-label="Chọn tất cả dòng trên trang hiện tại" disabled={busy || disabled} checked={selected.length === records.length} ref={(element) => { if (element) element.indeterminate = selected.length > 0 && selected.length < records.length }} onChange={(event) => select(event.target.checked ? records.map((record) => String(record._id)) : [])} /></th>
        : <td className="admin-table-check-cell" key="selection" onClick={(event) => event.stopPropagation()}>{canSelect && <input type="checkbox" aria-label={`Chọn bản ghi ${id}`} disabled={busy || disabled} checked={selectedIds.has(id)} onChange={(event) => select(event.target.checked ? [...selected, id] : selected.filter((value) => value !== id))} />}</td>),
      ...cells.map((cell, index) => isValidElement(cell) ? cloneElement(cell, { hidden: hiddenColumns.includes(index), style: hiddenColumns.includes(index) ? { ...cell.props.style, display: 'none' } : cell.props.style }) : cell),
    ])
  }
  // Keep original React row keys rather than the encoded keys from Children.toArray.
  const transformSection = (section) => {
    if (!isValidElement(section) || !['thead', 'tbody', 'tfoot'].includes(section.type)) return section
    const rows = []
    Children.forEach(section.props.children, (row, index) => {
      const transformed = transformRow(row, section.type === 'thead')
      rows.push(isValidElement(transformed) ? cloneElement(transformed, { key: row.key ?? index }) : transformed)
    })
    return cloneElement(section, {}, rows)
  }
  const exportData = exportRows ? exportRows(selectedRecords.length ? selectedRecords : records) : (selectedRecords.length ? selectedRecords : records).map((record) => ({ id: record._id }))
  const exportSelection = async (format) => {
    if (exporting) return
    setExporting(true)
    try { await downloadAdminData(tableId, exportData, format) } catch (error) {
      if (onExportError) onExportError(error)
      else setResults([{ id: 'export', name: 'Xuất dữ liệu', success: false, message: error.message }])
    } finally { setExporting(false) }
  }

  return (
    <div className="admin-table-container">
      <div className="admin-table-toolbar">
        <span role="status">{selected.length ? `Đã chọn ${selected.length} / ` : ''}{records.length} dòng {selectionScopeRows ? 'đã tải' : 'trên trang'}</span>
        {selected.length > 0 && <button type="button" disabled={busy} onClick={() => select([])}>Bỏ chọn</button>}
        {actions.map((action) => <button type="button" key={action.key} disabled={!action.records.length || busy || disabled} className={action.danger ? 'is-danger' : ''} onClick={() => openAction(action)}><span className="material-symbols-outlined" aria-hidden="true">{action.icon || 'checklist'}</span>{action.label}</button>)}
        <div className="admin-table-toolbar-end">
          <AdminKeyboardShortcuts actions={[
            { key: 'f', label: 'Tìm kiếm trong danh sách', run: () => document.querySelector('main [data-admin-search]')?.focus() },
            ...(onView ? [{ key: 'v', label: 'Xem một dòng đã chọn', disabled: disabled || busy || selectedRecords.length !== 1, run: () => onView(selectedRecords[0]) }] : []),
            ...(onCreate ? [{ key: 'n', label: 'Thêm mới', disabled: disabled || busy, run: onCreate }] : []),
            ...(onEdit ? [{ key: 'e', label: 'Sửa một dòng đã chọn', disabled: disabled || busy || selectedRecords.length !== 1, run: () => onEdit(selectedRecords[0]) }] : []),
            ...(formId ? [{ key: 's', label: 'Lưu biểu mẫu đang mở', inForm: true, run: () => {
              const form = document.getElementById(formId)
              const dialog = form?.closest('[role="dialog"]')
              if (dialog && !dialog.querySelector('[type="submit"]:disabled')) form.requestSubmit()
            } }] : []),
            ...(actions.some((action) => action.key === 'delete') ? [{ key: 'd', label: 'Yêu cầu xóa các dòng đã chọn', disabled: disabled || busy || !selectedRecords.length, run: () => openAction(actions.find((action) => action.key === 'delete')) }] : []),
          ]} />
          {exportRows && <details><summary><span className="material-symbols-outlined" aria-hidden="true">download</span>Xuất dữ liệu</summary><div className="admin-table-popover">{exportFormats.map((format) => <button type="button" key={format} disabled={!exportData.length || busy || disabled || exporting} onClick={() => exportSelection(format)}>{format.toUpperCase()} · {selected.length ? 'Dòng đã chọn' : selectionScopeRows ? 'Dòng đã tải' : 'Trang hiện tại'}</button>)}</div></details>}
          <details><summary><span className="material-symbols-outlined" aria-hidden="true">view_column</span>Cột hiển thị</summary><div className="admin-table-popover">{optional.map(({ index, label }) => <label key={index}><input type="checkbox" checked={!hiddenColumns.includes(index)} onChange={(event) => setColumn(index, event.target.checked)} />{label}</label>)}<button type="button" onClick={() => { setHidden([]); try { localStorage.removeItem(`admin-table-columns:${tableId}`) } catch { /* Storage may be disabled. */ } }}>Khôi phục cột mặc định</button></div></details>
        </div>
      </div>
      <div className="admin-table-scroll"><table {...props}>{sections.map(transformSection)}</table></div>
      <AdminConfirmDialog open={Boolean(pendingAction)} onClose={() => { if (!busy) setPendingAction(null) }} onConfirm={executeBulk} confirming={busy} confirmDisabled={pendingAction?.reasonRequired && !reason.trim()} title={pendingAction?.label || ''} tone={pendingAction?.danger ? 'danger' : 'primary'}>
        <p className="mb-3 text-sm text-slate-600">{pendingAction?.confirmation ?? <>Xác nhận {pendingAction?.label?.toLowerCase()} cho {pendingAction?.records?.length || 0} bản ghi? {pendingAction?.description || 'Mỗi bản ghi vẫn được kiểm tra quyền và điều kiện trên máy chủ.'}</>}</p>
        {pendingAction?.reasonRequired && <label className="block text-sm">Lý do chặn tin (bắt buộc)<textarea className="mt-2 w-full rounded-md border border-slate-300 p-2 text-sm" value={reason} maxLength={500} disabled={busy} onChange={(event) => setReason(event.target.value)} /></label>}
      </AdminConfirmDialog>
      <AdminModal open={Boolean(results)} onClose={() => setResults(null)} title="Kết quả xử lý" size="md">
        <p className="mb-3 text-sm" role="status">Thành công: {results?.filter((result) => result.success).length || 0} · Thất bại: {results?.filter((result) => !result.success).length || 0}</p>
        <ul className="max-h-80 space-y-2 overflow-y-auto text-xs">{results?.map((result) => <li key={result.id} className={result.success ? 'text-emerald-700' : 'text-rose-700'}>{result.name}: {result.success ? 'Thành công' : result.message}</li>)}</ul>
      </AdminModal>
    </div>
  )
}
