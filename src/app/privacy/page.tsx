import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Privacy Policy · 隐私政策 — Lektio",
  description:
    "Privacy policy for Lektio Web and the Lektio Browser Extension (Chrome / Microsoft Edge).",
};

export default function PrivacyPolicyPage() {
  return (
    <main className="min-h-screen bg-[#f8f9f8] text-stone-800 py-12 px-4 sm:px-6">
      <div className="max-w-3xl mx-auto">
        <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <Link
            href="/"
            className="inline-flex items-center gap-2.5 text-stone-900 font-bold text-lg tracking-tight hover:opacity-80 transition"
          >
            <span className="w-8 h-8 rounded-lg bg-[#058852] text-white inline-flex items-center justify-center text-base font-extrabold">
              L
            </span>
            <span>Lektio</span>
          </Link>
          <span className="text-xs font-medium text-stone-500 bg-white border border-stone-200 rounded-full px-3 py-1">
            Last updated / 更新日期：2026-12-28
          </span>
        </header>

        <article className="bg-white rounded-2xl border border-stone-200/80 shadow-[0_2px_12px_rgba(15,23,42,0.03)] p-6 sm:p-10 space-y-8">
          <section className="space-y-2 border-b border-stone-100 pb-6">
            <h1 className="text-2xl sm:text-3xl font-bold text-stone-900 tracking-tight">
              Privacy Policy / 隐私政策
            </h1>
            <p className="text-sm text-stone-500 leading-relaxed">
              This policy applies to <strong>Lektio Web</strong> (
              <a
                href="https://lektio.top"
                className="text-emerald-700 underline underline-offset-2"
              >
                lektio.top
              </a>
              ) and the <strong>Lektio Browser Extension</strong> for Microsoft
              Edge and Google Chrome.
              <br />
              本隐私政策适用于 <strong>Lektio 网页版</strong>（lektio.top）及{" "}
              <strong>Lektio 浏览器扩展</strong>（Microsoft Edge / Google Chrome）。
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-stone-900">
              1. Information We Access &amp; How It Is Used / 我们访问哪些信息及用途
            </h2>
            <div className="space-y-2 text-sm text-stone-600 leading-relaxed">
              <p>
                <strong>English:</strong> Lektio only accesses page content when
                you actively use its language-learning features:
              </p>
              <ul className="list-disc pl-5 space-y-1.5">
                <li>
                  <strong>YouTube Live Subtitles:</strong> When watching a
                  YouTube video, the extension reads the video&apos;s subtitle
                  tracks (CC) locally to display bilingual subtitles and
                  vocabulary highlights.
                </li>
                <li>
                  <strong>Active Lookup &amp; One-Click Import:</strong> Only
                  when you select a word/phrase or click &ldquo;Import&rdquo;,
                  the selected text or current article content is sent to obtain
                  contextual definitions or save the lesson into your Lektio
                  account.
                </li>
                <li>
                  <strong>Account &amp; Vocabulary Sync:</strong> When signed in
                  to Lektio, your saved vocabulary statuses, meanings, notes,
                  and reading progress sync with your private Lektio account.
                </li>
              </ul>
              <p className="pt-2">
                <strong>简体中文：</strong>Lektio 仅在你主动使用语言学习功能时访问当前页面内容：
              </p>
              <ul className="list-disc pl-5 space-y-1.5">
                <li>
                  <strong>YouTube 实时字幕：</strong>在你观看 YouTube 视频时，扩展仅在本地读取该视频的字幕轨（CC），用于显示双语字幕与词库高亮。
                </li>
                <li>
                  <strong>主动划词与一键导入：</strong>仅当你主动点击/选中单词、短语或点击「导入」时，才会读取选中文本或当前网页正文，用于获取语境释义或将文章保存到你的 Lektio 书库。
                </li>
                <li>
                  <strong>账号与词库同步：</strong>登录 Lektio 后，你的生词状态、释义、笔记与阅读进度会同步至你本人的 Lektio 私有账号。
                </li>
              </ul>
            </div>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-stone-900">
              2. Local Storage &amp; Sync / 本地存储与同步
            </h2>
            <div className="space-y-2 text-sm text-stone-600 leading-relaxed">
              <p>
                <strong>English:</strong> Vocabulary highlight caches and
                extension preferences are stored locally in your browser via{" "}
                <code className="px-1.5 py-0.5 rounded bg-stone-100 text-stone-700 text-xs">
                  chrome.storage.local
                </code>{" "}
                and{" "}
                <code className="px-1.5 py-0.5 rounded bg-stone-100 text-stone-700 text-xs">
                  chrome.storage.sync
                </code>{" "}
                so lookups remain fast and responsive. Vocabulary updates are
                synced strictly with your own Lektio account.
              </p>
              <p>
                <strong>简体中文：</strong>词库高亮缓存与扩展偏好设置保存在你的浏览器本地（
                <code className="px-1.5 py-0.5 rounded bg-stone-100 text-stone-700 text-xs">
                  chrome.storage.local
                </code>{" "}
                与{" "}
                <code className="px-1.5 py-0.5 rounded bg-stone-100 text-stone-700 text-xs">
                  chrome.storage.sync
                </code>
                ），以保证毫秒级高亮与查词体验，并仅与你本人的 Lektio 账号同步。
              </p>
            </div>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-stone-900">
              3. What We Never Do / 我们绝不做的事
            </h2>
            <div className="space-y-2 text-sm text-stone-600 leading-relaxed">
              <ul className="list-disc pl-5 space-y-1.5">
                <li>
                  We do <strong>not</strong> collect, track, sell, or share your
                  browsing history, personally identifiable information, or
                  payment details with advertisers or data brokers.
                </li>
                <li>
                  我们<strong>绝不</strong>收集、追踪、出售或向任何第三方广告商/数据机构共享你的浏览历史、个人身份信息或支付信息。
                </li>
                <li>
                  Web lookup requests can be paused or disabled at any time in
                  one click from the extension popup.
                  <br />
                  网页划词查词功能可随时在扩展弹窗中一键关闭。
                </li>
              </ul>
            </div>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-stone-900">
              4. Third-Party Services / 第三方服务
            </h2>
            <div className="space-y-2 text-sm text-stone-600 leading-relaxed">
              <p>
                <strong>English:</strong> Instant single-word/sentence fallback
                translations may query public dictionary or translation APIs
                (such as Google Translate, Youdao, or MyMemory) strictly for the
                text you actively look up. No cookies or browsing history are
                attached to these requests.
              </p>
              <p>
                <strong>简体中文：</strong>即时的单词/句子回退翻译可能仅将你主动查询的文本发送至公共词典或翻译接口（如 Google Translate、有道或 MyMemory），请求中不附带浏览历史或个人 Cookie。
              </p>
            </div>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-stone-900">
              5. Data Deletion &amp; Contact / 数据删除与联系方式
            </h2>
            <div className="space-y-2 text-sm text-stone-600 leading-relaxed">
              <p>
                <strong>English:</strong> You may uninstall the extension or
                clear browser extension storage at any time to remove all local
                cached data. To request deletion of your Lektio account or
                cloud-synced vocabulary/lessons, please contact us at{" "}
                <a
                  href="mailto:support@lektio.top"
                  className="text-emerald-700 font-medium underline underline-offset-2"
                >
                  support@lektio.top
                </a>
                .
              </p>
              <p>
                <strong>简体中文：</strong>你可以随时卸载扩展或清除浏览器扩展存储来删除全部本地缓存数据。如需删除你的 Lektio 账号及云端同步的词库/课程记录，请发送邮件至{" "}
                <a
                  href="mailto:support@lektio.top"
                  className="text-emerald-700 font-medium underline underline-offset-2"
                >
                  support@lektio.top
                </a>
                。
              </p>
            </div>
          </section>
        </article>

        <footer className="mt-8 text-center text-xs text-stone-400">
          © 2026 Lektio ·{" "}
          <Link href="/" className="hover:text-stone-600 underline underline-offset-2">
            Back to Home / 返回首页
          </Link>
        </footer>
      </div>
    </main>
  );
}
