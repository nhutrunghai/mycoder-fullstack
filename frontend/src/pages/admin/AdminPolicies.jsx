import { useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import AdminLayout from '../../components/AdminLayout.jsx'
import { deletePolicy, listPolicies, retryPolicy, setPolicyStatus, uploadPolicyPdf } from '../../api/adminService.js'

const action = 'inline-flex items-center justify-center gap-1 min-h-9 px-2 rounded-md text-sm font-medium hover:bg-slate-100 disabled:opacity-50 disabled:cursor-not-allowed'
function Icon({ name }) {
  return <span aria-hidden="true" className="material-symbols-outlined" style={{ fontSize: 19 }}>{name}</span>
}

export default function AdminPolicies() {
  const [page, setPage] = useState(1)
  const [busy, setBusy] = useState('')
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(null)
  const picker = useRef(null)
  const replacement = useRef(null)
  const client = useQueryClient()
  const library = useQuery({
    queryKey: ['admin-policies', page], queryFn: () => listPolicies(page),
    refetchInterval: query => query.state.data?.documents.some(d => d.indexing === 'processing') ? 4000 : false,
  })
  const { documents = [], pagination } = library.data ?? {}

  async function run(label, task, success, fallback) {
    if (busy) return
    setBusy(label)
    setError('')
    setNotice('')
    setRetry(null)
    try {
      await task()
      setNotice(success)
    } catch (err) {
      setError(err.message)
      if (fallback && !err.staged) setRetry(() => fallback)
    } finally {
      await client.invalidateQueries({ queryKey: ['admin-policies'] })
      setBusy('')
    }
  }
  function pick(doc) {
    replacement.current = doc
    picker.current.click()
  }
  function upload(file, doc) {
    setPage(1)
    run(`Đang xử lý ${file.name}…`, () => uploadPolicyPdf(file, doc?._id), 'Đã phát hành tài liệu.', () => upload(file, doc))
  }
  function onSelect(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    const doc = replacement.current
    if (!file.size || file.size > 5 * 1024 * 1024 || !/\.pdf$/i.test(file.name)) {
      setNotice('')
      setRetry(null)
      setError('Chọn một tệp PDF không rỗng, tối đa 5 MB.')
      return
    }
    if (doc && !window.confirm(`Thay “${doc.title}” bằng “${file.name}”? Bản mới sẽ được phát hành và bản cũ sẽ bị xóa.`)) return
    upload(file, doc)
  }

  return <AdminLayout title="Tài liệu chính sách" subtitle="Kho tài liệu của trợ lý MYCODER">
    <div className="space-y-4 text-sm text-slate-800">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-semibold text-base">Thư viện PDF {pagination && `(${pagination.total})`}</h2>
          <p className="text-xs mt-1 text-slate-600">Tối đa 5 MB, 50 trang và 18.000 ký tự mỗi tệp.</p>
        </div>
        <input ref={picker} type="file" hidden accept="application/pdf,.pdf" onChange={onSelect} />
        <button disabled={!!busy} onClick={() => pick(null)}
          className="inline-flex items-center gap-2 rounded-md bg-blue-700 px-4 py-2.5 font-semibold text-white hover:bg-blue-800 disabled:opacity-60">
          <Icon name="upload" />Tải PDF và phát hành
        </button>
      </div>
      <div role="status" className="break-words text-emerald-800 empty:hidden">{busy || notice}</div>
      {error && <div role="alert" className="text-red-700">{error} {retry && <button className={action} onClick={retry}>Thử tải lại</button>}</div>}
      {library.isPending ? <p>Đang tải thư viện…</p> : library.isError
        ? <button className={action} onClick={() => library.refetch()}>Không tải được thư viện · Thử lại</button>
        : !documents.length ? <p className="border-y py-8 text-center text-slate-600">Chưa có tài liệu.</p>
        : <div className="max-w-full overflow-x-auto border-y border-slate-200">
          <table className="w-full text-left whitespace-nowrap">
            <thead className="bg-slate-50 text-xs text-slate-600">
              <tr>{['Tài liệu', 'Dung lượng', 'Số đoạn', 'Trạng thái', 'Cập nhật', 'Thao tác'].map(h =>
                <th key={h} scope="col" className="p-3 font-semibold last:text-right">{h}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-slate-200">{documents.map(doc => {
              const active = doc.status === 'active'
              const pending = doc.indexing === 'processing'
              const failed = doc.indexing === 'failed'
              const disabled = !!busy || pending
              const label = pending ? 'Đang xử lý' : failed ? 'Thất bại' : active ? 'Đang phát hành' : 'Đã ẩn'
              return <tr key={doc._id}>
                <th scope="row" className="p-3 font-medium">
                  <div className="flex items-center gap-3">
                    <span className="text-red-600"><Icon name="picture_as_pdf" /></span>
                    <div className="min-w-40 max-w-xs whitespace-normal break-words">
                      {doc.pdf ? <a href={doc.source_url} target="_blank" rel="noopener noreferrer" className="hover:underline text-blue-800">{doc.title}</a> : doc.title}
                      <p className="mt-1 text-xs font-normal text-slate-500">{doc.pdf ? `${doc.pdf.pages} trang · Bản ${doc.version}` : 'Văn bản'}</p>
                    </div>
                  </div>
                </th>
                <td className="p-3">{doc.pdf ? `${Math.ceil(doc.pdf.bytes / 1024)} KB` : '—'}</td>
                <td className="p-3">{active ? doc.pdf?.chunks ?? '—' : 0}</td>
                <td className={`p-3 font-medium ${failed ? 'text-red-700' : active ? 'text-emerald-700' : 'text-slate-600'}`}>{label}</td>
                <td className="p-3">{new Date(doc.updated_at).toLocaleDateString('vi-VN')}</td>
                <td className="p-3 text-right">
                  {doc.pdf && <a className={action} href={doc.source_url} target="_blank" rel="noopener noreferrer" title="Xem PDF gốc"><Icon name="open_in_new" />Xem</a>}
                  {failed ? <button className={action} disabled={disabled} onClick={() => run('Đang xử lý lại…', () => retryPolicy(doc._id), 'Đã phát hành tài liệu.')}><Icon name="refresh" />Thử lại</button>
                    : <>
                      <button className={action} disabled={disabled} onClick={() => pick(doc)}><Icon name="sync_alt" />Thay tệp</button>
                      <button className={action} disabled={disabled} onClick={() => run('Đang cập nhật…',
                        () => setPolicyStatus(doc._id, active ? 'archived' : 'active'), active ? 'Đã ẩn khỏi chatbot.' : 'Đã phát hành lại.')}>
                        <Icon name={active ? 'visibility_off' : 'visibility'} />{active ? 'Ẩn' : 'Bật'}
                      </button>
                    </>}
                  <button className={`${action} text-red-700`} title="Xóa tài liệu" aria-label={`Xóa ${doc.title}`} disabled={disabled} onClick={() => {
                    if (window.confirm(`Xóa vĩnh viễn “${doc.title}”, tệp gốc và các đoạn đã lập chỉ mục?`)) {
                      run('Đang xóa…', async () => {
                        await deletePolicy(doc._id)
                        if (documents.length === 1 && page > 1) setPage(page - 1)
                      }, 'Đã xóa tài liệu.')
                    }
                  }}><Icon name="delete" /></button>
                </td>
              </tr>
            })}</tbody>
          </table>
        </div>}
      {pagination?.total_pages > 1 && <div className="flex justify-end items-center gap-3">
        <button className={action} disabled={page <= 1} onClick={() => setPage(page - 1)}>Trước</button>
        Trang {page} / {pagination.total_pages}
        <button className={action} disabled={page >= pagination.total_pages} onClick={() => setPage(page + 1)}>Sau</button>
      </div>}
    </div>
  </AdminLayout>
}
