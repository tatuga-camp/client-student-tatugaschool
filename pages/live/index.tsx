import Head from "next/head";
import Link from "next/link";
// Keep the react-query barrel first (see pages/live/[key].tsx).
import { useGetLanguage } from "../../react-query";
import { JoinLiveQuiz } from "../../components/signin/JoinWithCode";
import { quizLiveLanguage as t } from "../../data/languages";

/**
 * /live with no code: the address the lobby screen tells students to open.
 * A form like /welcome: centred on a phone, and on a computer a card that
 * fits its content (frameKind "fit"). Only /live/<code> plays full screen.
 */
function LiveCodePage() {
  const lang = useGetLanguage().data ?? "en";
  return (
    <>
      <Head>
        <title>{t.pageTitle(lang)}</title>
      </Head>
      <div className="app-scroll hideScrollBar h-full w-full bg-white font-Anuphan text-icon-color desk:h-auto desk:overflow-visible desk:bg-transparent">
        <main
          className="flex min-h-full flex-col justify-center bg-white px-[18px] desk:rounded-3xl desk:px-6 desk:shadow-[0_6px_0_#E3E8F0,0_24px_60px_rgba(20,24,48,.22)]"
          style={{
            paddingTop: "calc(var(--safe-top) + 24px)",
            paddingBottom: "calc(var(--safe-bottom) + 24px)",
          }}
        >
          <JoinLiveQuiz />
          <Link
            href="/welcome"
            className="chunky-btn chunky-btn-secondary mt-4 w-full"
          >
            {t.backToStart(lang)}
          </Link>
        </main>
      </div>
    </>
  );
}

LiveCodePage.getLayout = (page: React.ReactElement) => page;

export default LiveCodePage;
