import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import ListSizeControl from '../components/ListSizeControl.jsx'
import useScrollList from '../hooks/useScrollList.js'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import DashboardSidebar from '../components/DashboardSidebar.jsx'
import CandidateDashboardHeader from '../components/CandidateDashboardHeader.jsx'
import useDashboardTheme from '../hooks/useDashboardTheme.js'
import Toast from '../components/Toast.jsx'
import {
  createTopUpOrder,
  getTopUpOrder,
  getWallet,
  getWalletTransactions,
  readStoredTopUpSession,
  storeTopUpSession,
  validateTopUpAmount,
} from '../api/walletService.js'
import { queryKeys } from '../lib/queryKeys.js'
import './wallet-top-up.css'

const POLL_INTERVAL_MS = 7000
const BANK_CODE_FALLBACK = 'BIDV'

function formatMoney(value) {
  const amount = Number(value || 0)
  return amount.toLocaleString('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  })
}

function formatDateTime(value) {
  if (!value) return 'Ch\u01b0a c\u00f3'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Ch\u01b0a c\u00f3'
  return date.toLocaleString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })
}

function getOrderCode(order, payment) {
  return order?.order_code || payment?.order_code || ''
}

function getTransferContent(order, payment) {
  return payment?.transfer_content || getOrderCode(order, payment)
}

function getPaymentAccount(payment) {
  return payment?.account_number || payment?.va_number || ''
}

function getBankCode(payment) {
  const bankName = String(payment?.bank_short_name || payment?.bank_name || '').trim()
  if (/^[A-Z0-9_]+$/i.test(bankName)) return bankName
  return BANK_CODE_FALLBACK
}

function buildQrSrc(order, payment) {
  const directQr = payment?.qr_code_url || payment?.qr_code
  if (directQr) {
    if (String(directQr).startsWith('http') || String(directQr).startsWith('data:image')) {
      return directQr
    }
    return `data:image/png;base64,${directQr}`
  }

  const account = getPaymentAccount(payment)
  const transferContent = getTransferContent(order, payment)
  const amount = payment?.amount || order?.amount
  if (!account || !transferContent || !amount) return ''

  const bank = getBankCode(payment)
  const params = new URLSearchParams({
    amount: String(amount),
    addInfo: transferContent,
    accountName: payment?.account_holder_name || '',
  })
  return `https://img.vietqr.io/image/${bank}-${account}-compact2.png?${params.toString()}`
}

function mapTopUpStatus(status) {
  if (status === 'paid') return { label: '\u0110\u00e3 thanh to\u00e1n', className: 'bg-emerald-100 text-emerald-700' }
  if (status === 'expired') return { label: '\u0110\u00e3 qu\u00e1 h\u1ea1n', className: 'bg-rose-100 text-rose-700' }
  if (status === 'cancelled') return { label: '\u0110\u00e3 h\u1ee7y', className: 'bg-slate-100 text-slate-600' }
  if (status === 'failed') return { label: 'Thanh to\u00e1n th\u1ea5t b\u1ea1i', className: 'bg-rose-100 text-rose-700' }
  if (status === 'pending') return { label: '\u0110ang ch\u1edd thanh to\u00e1n', className: 'bg-amber-100 text-amber-700' }
  return { label: 'Ch\u01b0a x\u00e1c \u0111\u1ecbnh', className: 'bg-slate-100 text-slate-600' }
}

function mapTransactionStatus(status) {
  if (status === 'succeeded') return 'Th\u00e0nh c\u00f4ng'
  if (status === 'failed') return 'Th\u1ea5t b\u1ea1i'
  if (status === 'pending') return '\u0110ang x\u1eed l\u00fd'
  if (status === 'cancelled') return '\u0110\u00e3 h\u1ee7y'
  return status || '\u0110ang c\u1eadp nh\u1eadt'
}

function mapTransactionType(type) {
  if (type === 'top_up') return 'N\u1ea1p ti\u1ec1n'
  if (type === 'promotion_purchase') return 'D\u1ecbch v\u1ee5 v\u00ed'
  if (type === 'refund') return 'Ho\u00e0n ti\u1ec1n'
  if (type === 'adjustment') return '\u0110i\u1ec1u ch\u1ec9nh'
  return 'Giao d\u1ecbch v\u00ed'
}

function compactTransactionId(id) {
  const value = String(id || '')
  return value ? `#${value.slice(-8).toUpperCase()}` : '\u2014'
}

function normalizeSession(data) {
  if (!data) return null
  const order = data.order || null
  const payment = data.payment || null
  const orderCode = getOrderCode(order, payment)
  if (!orderCode) return null
  return {
    order,
    payment,
    createdAt: data.createdAt || new Date().toISOString(),
  }
}

export default function WalletTopUp({ embedded = false }) {
  const [darkMode, setDarkMode] = useDashboardTheme(!embedded)
  const queryClient = useQueryClient()
  const [amount, setAmount] = useState('')
  const [amountError, setAmountError] = useState('')
  const [transactionPage, setTransactionPage] = useState(1)
  const [session, setSession] = useState(() => normalizeSession(readStoredTopUpSession()))
  const [checking, setChecking] = useState(false)
  const [toast, setToast] = useState(null)
  const activeOrderCodeRef = useRef(getOrderCode(session?.order, session?.payment))
  const paidToastShownRef = useRef(new Set())

  const order = session?.order || null
  const payment = session?.payment || null
  const orderCode = getOrderCode(order, payment)
  const transferContent = getTransferContent(order, payment)
  const status = mapTopUpStatus(order?.status)
  const qrSrc = useMemo(() => buildQrSrc(order, payment), [order, payment])
  const walletQuery = useQuery({
    queryKey: queryKeys.wallet.details,
    queryFn: getWallet,
  })
  const [transactionSize, setTransactionSize] = useState(8)
  const transactionLimit = transactionSize === 'all' ? 20 : transactionSize
  const transactionsQuery = useQuery({
    queryKey: queryKeys.wallet.transactions({ page: transactionPage, limit: transactionLimit }),
    queryFn: () => getWalletTransactions({ page: transactionPage, limit: transactionLimit }),
  })
  const createOrderMutation = useMutation({
    mutationFn: createTopUpOrder,
  })
  const wallet = walletQuery.data || null
  const pendingAmount = order?.status === 'pending' ? Number(order.amount || payment?.amount || 0) : 0
  const pagination = transactionsQuery.data?.pagination || {
    page: transactionPage,
    limit: transactionLimit,
    total: 0,
    total_pages: 1,
  }
  const loading = transactionsQuery.isPending || transactionsQuery.isFetching
  const more = useScrollList({ enabled:transactionSize === 'all' && !loading && !transactionsQuery.isError,
    rows:transactionsQuery.data?.transactions || [], pagination, scope:transactionsQuery.dataUpdatedAt,
    loadPage:async page => (await getWalletTransactions({page,limit:transactionLimit})).transactions })
  const transactions = more.rows
  const creating = createOrderMutation.isPending

  useEffect(() => {
    activeOrderCodeRef.current = orderCode
  }, [orderCode])

  useEffect(() => {
    const error = walletQuery.error || transactionsQuery.error
    if (error) {
      setToast({ type: 'error', message: error.message || 'Kh\u00f4ng th\u1ec3 t\u1ea3i d\u1eef li\u1ec7u v\u00ed.' })
    }
  }, [transactionsQuery.error, walletQuery.error])

  const refreshWalletAndHistory = useCallback(async (page = transactionPage) => {
    if (page !== transactionPage) setTransactionPage(page)
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.wallet.details }),
      queryClient.invalidateQueries({ queryKey: queryKeys.wallet.transactions({ page, limit: transactionLimit }) }),
    ])
  }, [queryClient, transactionPage, transactionLimit])

  const checkOrderStatus = useCallback(async ({ silent = false } = {}) => {
    if (!orderCode) return null

    const requestedOrderCode = orderCode
    if (!silent) setChecking(true)
    try {
      const nextOrder = await getTopUpOrder(requestedOrderCode)

      if (activeOrderCodeRef.current !== requestedOrderCode) {
        return nextOrder
      }

      const nextSession = normalizeSession({
        ...session,
        order: nextOrder || order,
        payment,
      })
      setSession(nextSession)
      storeTopUpSession(nextSession)

      if (nextOrder?.status === 'paid') {
        storeTopUpSession(null)
        await refreshWalletAndHistory(1)

        if (!paidToastShownRef.current.has(requestedOrderCode)) {
          paidToastShownRef.current.add(requestedOrderCode)
          setToast({ type: 'success', message: 'N\u1ea1p ti\u1ec1n th\u00e0nh c\u00f4ng. S\u1ed1 d\u01b0 v\u00ed \u0111\u00e3 \u0111\u01b0\u1ee3c c\u1eadp nh\u1eadt.' })
        }
      }

      return nextOrder
    } catch (error) {
      if (!silent) {
        setToast({ type: 'error', message: error.message || 'Kh\u00f4ng th\u1ec3 ki\u1ec3m tra tr\u1ea1ng th\u00e1i thanh to\u00e1n.' })
      }
      return null
    } finally {
      if (!silent) setChecking(false)
    }
  }, [order, orderCode, payment, refreshWalletAndHistory, session])

  useEffect(() => {
    if (!orderCode || order?.status !== 'pending') return undefined

    checkOrderStatus({ silent: true })
    const intervalId = window.setInterval(() => {
      checkOrderStatus({ silent: true })
    }, POLL_INTERVAL_MS)

    const handleFocus = () => {
      checkOrderStatus({ silent: true })
    }
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        checkOrderStatus({ silent: true })
      }
    }

    window.addEventListener('focus', handleFocus)
    document.addEventListener('visibilitychange', handleVisibility)

    return () => {
      window.clearInterval(intervalId)
      window.removeEventListener('focus', handleFocus)
      document.removeEventListener('visibilitychange', handleVisibility)
    }
  }, [checkOrderStatus, orderCode, order?.status])

  const handleAmountChange = (event) => {
    const nextValue = event.target.value.replace(/[^\d]/g, '')
    setAmount(nextValue)
    if (amountError) setAmountError('')
  }

  const handleCreateOrder = async (event) => {
    event.preventDefault()
    const validationMessage = validateTopUpAmount(Number(amount))
    if (validationMessage) {
      setAmountError(validationMessage)
      return
    }

    try {
      const data = await createOrderMutation.mutateAsync(Number(amount))
      const nextSession = normalizeSession({
        ...data,
        createdAt: new Date().toISOString(),
      })
      activeOrderCodeRef.current = getOrderCode(nextSession?.order, nextSession?.payment)
      setChecking(false)
      setSession(nextSession)
      storeTopUpSession(nextSession)
      setToast({ type: 'success', message: '\u0110\u00e3 t\u1ea1o l\u1ec7nh n\u1ea1p. Vui l\u00f2ng chuy\u1ec3n kho\u1ea3n \u0111\u00fang th\u00f4ng tin hi\u1ec3n th\u1ecb.' })
    } catch (error) {
      setToast({ type: 'error', message: error.message || 'Kh\u00f4ng th\u1ec3 t\u1ea1o l\u1ec7nh n\u1ea1p ti\u1ec1n.' })
    }
  }

  const handleCopy = async (value, label) => {
    if (!value) return

    try {
      await navigator.clipboard.writeText(value)
      setToast({ type: 'success', message: `\u0110\u00e3 sao ch\u00e9p ${label}.` })
    } catch {
      setToast({ type: 'error', message: `Kh\u00f4ng th\u1ec3 sao ch\u00e9p ${label}.` })
    }
  }

  const handleNewOrder = () => {
    activeOrderCodeRef.current = ''
    setChecking(false)
    setSession(null)
    storeTopUpSession(null)
    setAmount('')
    setAmountError('')
  }

  const handleChangePage = (nextPage) => {
    if (nextPage < 1 || nextPage > pagination.total_pages) return
    if (nextPage === transactionPage) {
      void refreshWalletAndHistory(nextPage)
      return
    }
    setTransactionPage(nextPage)
  }

  const content = (
    <>
      <Toast toast={toast} onClose={() => setToast(null)} />
        <div className="candidate-dashboard-main--wallet wallet-top-up__content">

        <section className="wallet-top-up__overview">
          <article className="wallet-panel wallet-balance-panel">
            <div className="wallet-balance-panel__top">
              <div className="wallet-balance-panel__label">
                <span className="wallet-icon-tile"><span className="material-symbols-outlined" aria-hidden="true">account_balance_wallet</span></span>
                <span>Ví của bạn</span>
              </div>
              <span className={`wallet-status${wallet?.status === 'locked' ? ' wallet-status--locked' : ''}`}>
                <span aria-hidden="true" />
                {wallet?.status === 'locked'
                  ? 'Đang khóa'
                  : walletQuery.isPending
                    ? 'Đang tải'
                    : walletQuery.isError
                      ? 'Chưa xác định'
                      : 'Khả dụng'}
              </span>
            </div>
            <p className="wallet-balance-panel__caption">Số dư hiện tại</p>
            <p className="wallet-balance-panel__amount">
              {walletQuery.isPending ? '...' : walletQuery.isError ? '—' : formatMoney(wallet?.balance)}
            </p>
            <div className="wallet-balance-panel__meta">
              <span><i aria-hidden="true" />Đang chờ: <strong>{formatMoney(pendingAmount)}</strong></span>
              <span aria-hidden="true">•</span>
              <span>Mã lệnh: <strong>{orderCode || 'Chưa có'}</strong></span>
            </div>
            <div className="wallet-balance-panel__footer">
              <span className="material-symbols-outlined" aria-hidden="true">payments</span>
              Sẵn sàng thanh toán các dịch vụ và tiện ích trên MYCODER
            </div>
          </article>

          <article className="wallet-panel wallet-benefits-panel">
            <div className="wallet-benefits-panel__heading">
              <h2>Tiện ích &amp; Dịch vụ hỗ trợ từ Ví MYCODER</h2>
              <span>Tiện ích</span>
            </div>
            <div className="wallet-benefits">
              <div className="wallet-benefit">
                <span className="wallet-benefit__icon material-symbols-outlined" aria-hidden="true">auto_awesome</span>
                <span><strong>Đẩy hồ sơ ưu tiên</strong><small>Tăng cơ hội tiếp cận nhà tuyển dụng IT</small></span>
              </div>
              <div className="wallet-benefit">
                <span className="wallet-benefit__icon material-symbols-outlined" aria-hidden="true">task</span>
                <span><strong>Mở khóa mẫu CV cao cấp</strong><small>Sử dụng kho mẫu CV chuyên nghiệp</small></span>
              </div>
              <div className="wallet-benefit">
                <span className="wallet-benefit__icon material-symbols-outlined" aria-hidden="true">bolt</span>
                <span><strong>Dịch vụ ứng tuyển nhanh</strong><small>Nộp đơn nhanh không cần điền lại thông tin</small></span>
              </div>
            </div>
            <div className="wallet-security-note">
              <span className="material-symbols-outlined" aria-hidden="true">verified_user</span>
              An toàn <b>•</b> Tự động đối soát <b>•</b> Miễn phí giao dịch
            </div>
          </article>
        </section>

        <section className="wallet-top-up__main">
          <article className="wallet-panel wallet-create-panel">
            <div className="wallet-section-heading">
              <span className="wallet-icon-tile">
                <span className="material-symbols-outlined" aria-hidden="true">account_balance_wallet</span>
              </span>
              <div>
                <h2 className="text-lg font-extrabold text-slate-900">{'T\u1ea1o l\u1ec7nh n\u1ea1p'}</h2>
                <p className="text-sm font-medium text-slate-500">{'Nh\u1eadp s\u1ed1 ti\u1ec1n mu\u1ed1n n\u1ea1p v\u00e0o v\u00ed.'}</p>
              </div>
            </div>

            <form onSubmit={handleCreateOrder} className="wallet-top-up-form">
              <label className="block">
                  <span className="wallet-field-label">{'S\u1ed1 ti\u1ec1n mu\u1ed1n n\u1ea1p (VND)'}</span>
                <div className="wallet-amount-control">
                  <input
                    value={amount}
                    onChange={handleAmountChange}
                    inputMode="numeric"
                    placeholder={'V\u00ed d\u1ee5: 100000'}
                    className="wallet-amount-input"
                  />
                  <span>VND</span>
                </div>
                {amountError && <span className="mt-2 block text-sm font-semibold text-rose-600">{amountError}</span>}
              </label>

              <div className="wallet-quick-amounts">
                {[50000, 100000, 200000, 500000].map((quickAmount) => (
                  <button
                    key={quickAmount}
                    type="button"
                    aria-pressed={amount === String(quickAmount)}
                    onClick={() => {
                      setAmount(String(quickAmount))
                      setAmountError('')
                    }}
                  >
                    {quickAmount.toLocaleString('vi-VN')} đ
                  </button>
                ))}
              </div>

              <button
                type="submit"
                disabled={creating}
                className="wallet-primary-button"
              >
                <span className="material-symbols-outlined !text-[19px]">{creating ? 'progress_activity' : 'add_card'}</span>
                {creating ? '\u0110ang t\u1ea1o l\u1ec7nh...' : 'T\u1ea1o l\u1ec7nh n\u1ea1p'}
              </button>
            </form>

            {session && (
              <div className="wallet-pending-alert" role="status">
                <span className="material-symbols-outlined" aria-hidden="true">{order?.status === 'pending' ? 'schedule' : 'info'}</span>
                <span>
                  <strong>{order?.status === 'pending' ? 'Đang có lệnh nạp chờ thanh toán' : `Lệnh nạp ${status.label.toLowerCase()}`}</strong>
                  <small>
                    {order?.status === 'pending'
                      ? `Bạn có một lệnh nạp ${formatMoney(pendingAmount)} chưa hoàn tất. Vui lòng quét mã QR hoặc chuyển khoản theo thông tin bên phải.`
                      : 'Phiên nạp gần nhất được lưu để tiếp tục kiểm tra trạng thái.'}
                  </small>
                </span>
              </div>
            )}
          </article>

          <article className="wallet-panel wallet-payment-panel">
            {order ? (
              <div className="wallet-payment-layout">
                <section className="wallet-qr-card" aria-label="Quét mã VietQR">
                  <h3>Quét mã VietQR</h3>
                  <div className="wallet-qr-card__body">
                  {qrSrc ? (
                    <img src={qrSrc} alt={'QR thanh to\u00e1n n\u1ea1p ti\u1ec1n'} />
                  ) : (
                    <div className="wallet-qr-card__empty">
                      {'Ch\u01b0a c\u00f3 QR thanh to\u00e1n'}
                    </div>
                  )}
                  </div>
                  <p>Mở ứng dụng ngân hàng và quét mã để điền thông tin tự động</p>
                </section>

                <section className="wallet-transfer-panel" aria-labelledby="wallet-transfer-heading">
                  <div className="wallet-transfer-panel__heading">
                    <h3 id="wallet-transfer-heading">Chuyển khoản thủ công</h3>
                    <span className={`wallet-order-status ${status.className}`}>{status.label}</span>
                  </div>
                  <div className="wallet-transfer-rows">
                  <PaymentInfoRow label={'Ng\u00e2n h\u00e0ng'} value={payment?.bank_name || '\u0110ang c\u1eadp nh\u1eadt'} />
                  <PaymentInfoRow
                    label={'S\u1ed1 t\u00e0i kho\u1ea3n'}
                    value={getPaymentAccount(payment) || '\u0110ang c\u1eadp nh\u1eadt'}
                    onCopy={() => handleCopy(getPaymentAccount(payment), 's\u1ed1 t\u00e0i kho\u1ea3n')}
                  />
                  <PaymentInfoRow label={'Ch\u1ee7 t\u00e0i kho\u1ea3n'} value={payment?.account_holder_name || '\u0110ang c\u1eadp nh\u1eadt'} />
                  <PaymentInfoRow label={'S\u1ed1 ti\u1ec1n'} value={formatMoney(payment?.amount || order?.amount)} highlight />
                  <PaymentInfoRow
                    label={'N\u1ed9i dung chuy\u1ec3n kho\u1ea3n'}
                    value={transferContent}
                    onCopy={() => handleCopy(transferContent, 'n\u1ed9i dung chuy\u1ec3n kho\u1ea3n')}
                    highlight
                  />
                  <PaymentInfoRow label={'M\u00e3 \u0111\u01a1n n\u1ea1p'} value={orderCode} onCopy={() => handleCopy(orderCode, 'm\u00e3 \u0111\u01a1n n\u1ea1p')} />
                  </div>

                  <div className="wallet-payment-actions">
                    <button
                      type="button"
                      onClick={() => checkOrderStatus()}
                      disabled={checking || order?.status !== 'pending'}
                      className="wallet-confirm-button"
                    >
                      <span className="material-symbols-outlined" aria-hidden="true">{checking ? 'progress_activity' : 'check'}</span>
                      {checking ? '\u0110ang ki\u1ec3m tra...' : 'T\u00f4i \u0111\u00e3 chuy\u1ec3n kho\u1ea3n'}
                    </button>
                    <button
                      type="button"
                      onClick={handleNewOrder}
                      className="wallet-secondary-button"
                    >
                      <span className="material-symbols-outlined" aria-hidden="true">refresh</span>
                      {'T\u1ea1o l\u1ec7nh m\u1edbi'}
                    </button>
                  </div>
                  <p className="wallet-transfer-hint">
                    <span className="material-symbols-outlined" aria-hidden="true">warning</span>
                    Lưu ý: Chuyển đúng số tiền và nội dung để hệ thống tự động ghi nhận tức thì.
                  </p>
                </section>
              </div>
            ) : (
                <div className="wallet-empty-payment">
                  <span className="material-symbols-outlined" aria-hidden="true">qr_code_2</span>
                  <strong>{'Ch\u01b0a c\u00f3 l\u1ec7nh n\u1ea1p'}</strong>
                  <p>{'T\u1ea1o l\u1ec7nh n\u1ea1p \u0111\u1ec3 hi\u1ec3n th\u1ecb QR v\u00e0 th\u00f4ng tin chuy\u1ec3n kho\u1ea3n.'}</p>
                </div>
            )}
          </article>
        </section>

        <section className="wallet-panel wallet-history-panel">
          <div className="wallet-history-panel__heading">
            <div>
              <h2 className="text-lg font-extrabold text-slate-900">{'L\u1ecbch s\u1eed giao d\u1ecbch v\u00ed'}</h2>
              <p className="text-sm font-medium text-slate-500">{'Giao d\u1ecbch n\u1ea1p ti\u1ec1n s\u1ebd xu\u1ea5t hi\u1ec7n sau khi backend ghi nh\u1eadn th\u00e0nh c\u00f4ng.'}</p>
            </div>
            <button
              type="button"
              onClick={() => handleChangePage(1)}
              className="wallet-refresh-button"
            >
              <span className="material-symbols-outlined !text-[18px]">refresh</span>
              {'L\u00e0m m\u1edbi'}
            </button>
          </div>

          <div className="wallet-transactions-scroll">
            <table className="wallet-transactions-table">
              <thead>
                <tr>
                  <th>Mã giao dịch</th>
                  <th>Ngày tạo</th>
                  <th>Phương thức</th>
                  <th>Số tiền</th>
                  <th>Trạng thái</th>
                  <th>Chi tiết</th>
                </tr>
              </thead>
              <tbody>
                {transactions.length ? transactions.map((transaction) => (
                  <tr key={transaction._id || `${transaction.created_at}-${transaction.amount}`}>
                    <td className="wallet-transaction-id">{compactTransactionId(transaction._id)}</td>
                    <td>{formatDateTime(transaction.created_at)}</td>
                    <td>{transaction.reference_type === 'payment' ? 'Chuyển khoản' : mapTransactionType(transaction.type)}</td>
                    <td className={transaction.direction === 'debit' ? 'wallet-transaction-amount wallet-transaction-amount--debit' : 'wallet-transaction-amount'}>
                      {transaction.direction === 'debit' ? '-' : '+'}{formatMoney(transaction.amount)}
                    </td>
                    <td><span className={`wallet-transaction-status wallet-transaction-status--${transaction.status || 'pending'}`}>{mapTransactionStatus(transaction.status)}</span></td>
                    <td className="wallet-transaction-description">{transaction.description || mapTransactionType(transaction.type)}</td>
                  </tr>
                )) : (
                  <tr>
                    <td colSpan="6" className="wallet-transactions-empty">
                      <strong>
                        {transactionsQuery.isError
                          ? 'Không thể tải lịch sử giao dịch'
                          : loading
                            ? 'Đang tải lịch sử...'
                            : 'Chưa có giao dịch nào'}
                      </strong>
                      {!loading && !transactionsQuery.isError && <span>Giao dịch ví sẽ hiển thị tại đây sau khi hệ thống xác nhận thành công.</span>}
                      {transactionsQuery.isError && <span>Hãy làm mới để thử tải lại.</span>}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="wallet-history-pagination">
            {transactionSize === 'all' ? <p>Đã tải {transactions.length} / {pagination.total} giao dịch</p> : <>
            <p>{'Trang'} {pagination.page || 1}/{pagination.total_pages || 1}</p>
            <div>
              <button
                type="button"
                onClick={() => handleChangePage((pagination.page || 1) - 1)}
                disabled={(pagination.page || 1) <= 1}
              >
                {'Tr\u01b0\u1edbc'}
              </button>
              <button
                type="button"
                onClick={() => handleChangePage((pagination.page || 1) + 1)}
                disabled={(pagination.page || 1) >= (pagination.total_pages || 1)}
              >
                {'Sau'}
              </button>
            </div></>}
            <ListSizeControl value={transactionSize} sizes={[8,15,20]} unit="giao dịch" more={more} onChange={v=>{setTransactionSize(v);setTransactionPage(1)}} />
          </div>
        </section>
        </div>
    </>
  )
  if (embedded) return <div className="wallet-top-up">{content}</div>
  return (
    <div className={`candidate-dashboard-shell candidate-dashboard-page wallet-top-up${darkMode ? ' candidate-dashboard-shell--dark' : ''}`}>
      <DashboardSidebar activeKey="wallet" />
      <main className="candidate-dashboard-main">
        <CandidateDashboardHeader title="Ví & nạp tiền" subtitle="Quản lý số dư và giao dịch" darkMode={darkMode} onToggleTheme={() => setDarkMode((current) => !current)} />
        {content}
      </main>
    </div>
  )
}

function PaymentInfoRow({ label, value, onCopy, highlight = false }) {
  return (
    <div className="wallet-transfer-row">
      <span className="wallet-transfer-row__label">{label}</span>
      <strong className={highlight ? 'wallet-transfer-row__value wallet-transfer-row__value--highlight' : 'wallet-transfer-row__value'}>{value}</strong>
      {onCopy && (
        <button type="button" onClick={onCopy} aria-label={`Sao chép ${label}`} title={`Sao chép ${label}`}>
          <span className="material-symbols-outlined" aria-hidden="true">content_copy</span>
          <span>Sao chép</span>
        </button>
      )}
    </div>
  )
}
