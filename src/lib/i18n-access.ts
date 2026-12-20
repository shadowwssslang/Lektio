import type { UILocale } from "./types";

export const LAST_REQUEST_EMAIL_KEY = "lektio_last_request_email";

export interface AccessUIStrings {
  // Entry buttons
  entryApply: string;
  entryCheckStatus: string;
  // Drawer chrome
  drawerKicker: string;
  drawerTitle: string;
  closeLabel: string;
  // Verbatim intro parts (boldMiddle rendered as <strong>)
  introBefore: string;
  introBold: string;
  introAfter: string;
  // Form fields
  emailLabel: string;
  emailPlaceholder: string;
  langsLabel: string;
  langsHint: string;
  customLangPlaceholder: string;
  customLangAdd: string;
  reasonLabel: string;
  reasonPlaceholder: string;
  reasonCounter: (count: number) => string;
  reasonMinWarn: string;
  submitLabel: string;
  submittingLabel: string;
  // Validation errors
  errEmailRequired: string;
  errEmailInvalid: string;
  errReasonMin: string;
  errReasonMax: string;
  errGeneric: string;
  // Success & duplicate states
  successTitle: string;
  successBody: string;
  goToLoginLabel: string;
  doneLabel: string;
  dupApprovedTitle: string;
  dupApprovedBody: string;
  dupPendingTitle: string;
  dupPendingBody: string;
  dupArchivedTitle: string;
  dupArchivedBody: string;
  // Login 4-state messages
  statusPendingTitle: string;
  statusPendingBody: string;
  statusArchivedTitle: string;
  statusArchivedBody: string;
  statusBackHome: string;
  statusNotFoundTitle: string;
  statusNotFoundBody: string;
  statusApplyWithEmail: string;
  statusChecking: string;
  // Admin console
  adminTitle: string;
  adminSubtitle: string;
  adminBackHome: string;
  adminTabPending: string;
  adminTabApproved: string;
  adminTabArchived: string;
  adminApprove: string;
  adminArchive: string;
  adminRestorePending: string;
  adminEmpty: string;
  adminLoading: string;
  adminUndoMsg: (email: string, actionLabel: string) => string;
  adminUndoBtn: string;
  adminActionApproved: string;
  adminActionArchived: string;
  adminActionPending: string;
}

const ZH_ACCESS: AccessUIStrings = {
  entryApply: "申请一席",
  entryCheckStatus: "查看申请状态",
  drawerKicker: "PRIVATE EDITION · REQUEST ACCESS",
  drawerTitle: "申请一席",
  closeLabel: "关闭",
  introBefore:
    "Lektio 是作者自费维护的小众阅读空间，服务器和 AI 查词预算都很有限。为了把仅有的名额留给真正认同大量沉浸听读的人（而不是来薅免费额度的），请务必认真写下",
  introBold: "你为什么想用 Lektio",
  introAfter:
    "。如果只是随手点进来试试看，或者更习惯背词表、刷语法题、打卡闯关这类传统学法，市面上其他工具会更适合你。审核通过后不会另发邮件通知，过一两天直接用你填的邮箱回来登录即可（后台放行后自动解锁）。",
  emailLabel: "常用邮箱",
  emailPlaceholder: "you@example.com",
  langsLabel: "想读的语种",
  langsHint: "可多选，也可手动添加其他语种",
  customLangPlaceholder: "其他语种，如 Latin / Swahili…",
  customLangAdd: "添加",
  reasonLabel: "为什么想用 Lektio",
  reasonPlaceholder: "说说你为什么想用 Lektio，以及你打算拿它读些什么……（必填，至少 20 字）",
  reasonCounter: (count) => `${count} / 2000`,
  reasonMinWarn: "至少填写 20 个字，认真写更容易通过",
  submitLabel: "提交申请",
  submittingLabel: "正在提交…",
  errEmailRequired: "请填写邮箱地址。",
  errEmailInvalid: "邮箱格式看起来不太对，请检查后再提交。",
  errReasonMin: "请至少写满 20 个字，说说你为什么想用 Lektio。",
  errReasonMax: "留言最多 2000 字，请适当精简。",
  errGeneric: "提交暂时遇到一点问题，请稍后再试。",
  successTitle: "申请已收到",
  successBody:
    "我们不会另发邮件通知。过一两天直接用你填写的邮箱回来登录即可，后台放行后会自动解锁。",
  goToLoginLabel: "前往登录页查看状态",
  doneLabel: "好的",
  dupApprovedTitle: "你的邮箱已获放行",
  dupApprovedBody: "无需重复申请，现在就可以直接用这个邮箱登录 Lektio。",
  dupPendingTitle: "你的申请正在队列中",
  dupPendingBody: "我们已收到你的来信，审核通过后直接用此邮箱回来登录即可。",
  dupArchivedTitle: "本期内测暂未开通",
  dupArchivedBody:
    "感谢你的来信，本期内测名额非常有限暂未能为你开通席位，欢迎先通过首页免费理念与学习资源继续阅读。",
  statusPendingTitle: "申请审核中",
  statusPendingBody: "你的申请正在队列中，通过后直接用此邮箱登录即可。",
  statusArchivedTitle: "本期暂未开通席位",
  statusArchivedBody:
    "感谢你的来信，本期内测名额非常有限暂未能为你开通席位，欢迎先通过首页免费理念与学习资源继续阅读。",
  statusBackHome: "返回首页了解理念",
  statusNotFoundTitle: "尚未找到申请记录",
  statusNotFoundBody: "这个邮箱尚未提交过内测申请。可以先花一分钟写下你想用 Lektio 的理由。",
  statusApplyWithEmail: "用此邮箱申请一席",
  statusChecking: "正在核对资格…",
  adminTitle: "内测席位审核",
  adminSubtitle: "零发信 · 放行后用户直接用原邮箱登录即可解锁",
  adminBackHome: "返回首页",
  adminTabPending: "待审核",
  adminTabApproved: "已放行",
  adminTabArchived: "已忽略",
  adminApprove: "同意放行",
  adminArchive: "忽略",
  adminRestorePending: "移回待审",
  adminEmpty: "当前分组暂无记录",
  adminLoading: "正在读取申请列表…",
  adminUndoMsg: (email, actionLabel) => `已将 ${email} 标记为「${actionLabel}」`,
  adminUndoBtn: "撤回",
  adminActionApproved: "已放行",
  adminActionArchived: "已忽略",
  adminActionPending: "待审核",
};

const ZH_TW_ACCESS: AccessUIStrings = {
  ...ZH_ACCESS,
  entryApply: "申請一席",
  entryCheckStatus: "查看申請狀態",
  drawerTitle: "申請一席",
  closeLabel: "關閉",
  emailLabel: "常用信箱",
  langsLabel: "想讀的語種",
  langsHint: "可複選，也可手動新增其他語種",
  customLangPlaceholder: "其他語種，如 Latin / Swahili…",
  customLangAdd: "新增",
  submitLabel: "送出申請",
  submittingLabel: "正在送出…",
  goToLoginLabel: "前往登入頁查看狀態",
  doneLabel: "好的",
  adminTitle: "內測席位審核",
  adminBackHome: "返回首頁",
  adminTabPending: "待審核",
  adminTabApproved: "已放行",
  adminTabArchived: "已忽略",
  adminApprove: "同意放行",
  adminRestorePending: "移回待審",
  adminEmpty: "目前分組暫無紀錄",
  adminLoading: "正在讀取申請列表…",
  adminUndoBtn: "撤回",
};

const EN_ACCESS: AccessUIStrings = {
  entryApply: "Request Access",
  entryCheckStatus: "Check Status",
  drawerKicker: "PRIVATE EDITION · REQUEST ACCESS",
  drawerTitle: "Request Access",
  closeLabel: "Close",
  introBefore:
    "Lektio is an independent, self-funded reading space with a tight server and AI lookup budget. To save our limited seats for people who genuinely believe in learning through immersive reading and listening—not free-tier hunters—please tell us ",
  introBold: "why you want to use Lektio",
  introAfter:
    ". If you're just browsing out of curiosity, or prefer traditional methods like memorizing word lists, grammar drills, and streaks, other platforms will be a much better fit. We don't send approval emails—just come back in a day or two and sign in with the same email; your account unlocks automatically once approved.",
  emailLabel: "Email address",
  emailPlaceholder: "you@example.com",
  langsLabel: "Languages you want to read",
  langsHint: "Select any or add your own",
  customLangPlaceholder: "Other language, e.g. Latin / Swahili...",
  customLangAdd: "Add",
  reasonLabel: "Why you want to use Lektio",
  reasonPlaceholder:
    "Tell us why you want to use Lektio and what you plan to read here... (Required, min. 20 chars)",
  reasonCounter: (count) => `${count} / 2000`,
  reasonMinWarn: "Please write at least 20 characters.",
  submitLabel: "Submit Request",
  submittingLabel: "Submitting...",
  errEmailRequired: "Please enter your email address.",
  errEmailInvalid: "Please enter a valid email address.",
  errReasonMin: "Please write at least 20 characters explaining why you want to use Lektio.",
  errReasonMax: "Please keep your message within 2000 characters.",
  errGeneric: "Something went wrong. Please try again shortly.",
  successTitle: "Request received",
  successBody:
    "We don't send approval emails. Come back in a day or two and sign in with the same email—your account unlocks automatically once approved.",
  goToLoginLabel: "Go to Sign In to check status",
  doneLabel: "Done",
  dupApprovedTitle: "Already approved",
  dupApprovedBody: "This email is already approved. You can sign in right away.",
  dupPendingTitle: "Your request is in the queue",
  dupPendingBody:
    "We already have your request. Once approved, simply return and sign in with this email.",
  dupArchivedTitle: "No seat available this round",
  dupArchivedBody:
    "Thank you for writing to us. Seats in this private beta are very limited and we can't open one for you right now. Feel free to keep exploring the free philosophy and resources on our homepage.",
  statusPendingTitle: "Request in queue",
  statusPendingBody: "Your request is in the queue. Once approved, just sign in with this email.",
  statusArchivedTitle: "Unable to offer a seat this round",
  statusArchivedBody:
    "Thank you for writing to us. Seats in this private beta are very limited and we can't open one for you right now. Feel free to keep exploring the free philosophy and resources on our homepage.",
  statusBackHome: "Back to homepage",
  statusNotFoundTitle: "No request found for this email",
  statusNotFoundBody:
    "We haven't received an access request for this email yet. Take a minute to tell us why you'd like to use Lektio.",
  statusApplyWithEmail: "Request access with this email",
  statusChecking: "Checking access status...",
  adminTitle: "Access Requests",
  adminSubtitle: "Zero-email approval · users unlock automatically on sign-in",
  adminBackHome: "Back to home",
  adminTabPending: "Pending",
  adminTabApproved: "Approved",
  adminTabArchived: "Archived",
  adminApprove: "Approve",
  adminArchive: "Archive",
  adminRestorePending: "Move to Pending",
  adminEmpty: "No requests in this view",
  adminLoading: "Loading requests...",
  adminUndoMsg: (email, actionLabel) => `Marked ${email} as ${actionLabel}`,
  adminUndoBtn: "Undo",
  adminActionApproved: "Approved",
  adminActionArchived: "Archived",
  adminActionPending: "Pending",
};

export function getAccessStrings(locale: UILocale | string): AccessUIStrings {
  if (locale === "zh-TW") return ZH_TW_ACCESS;
  if (locale.startsWith("zh")) return ZH_ACCESS;
  return EN_ACCESS;
}
