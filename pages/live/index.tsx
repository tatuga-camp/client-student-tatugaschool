import Head from "next/head";
import Link from "next/link";
// Keep the react-query barrel first (see pages/live/[key].tsx).
import { useGetLanguage } from "../../react-query";
import { JoinLiveQuiz } from "../../components/signin/JoinWithCode";
import { WelcomeScreen } from "../../components/signin/WelcomeScreen";
import { quizLiveLanguage as t } from "../../data/languages";

/**
 * /live with no code: the address the lobby screen tells students to open.
 * The same screen as /welcome with its own form; only /live/<code> plays
 * full screen.
 */
function LiveCodePage() {
  const lang = useGetLanguage().data ?? "en";
  return (
    <>
      <Head>
        <title>{t.pageTitle(lang)}</title>
      </Head>
      <WelcomeScreen>
        <JoinLiveQuiz />
        <Link
          href="/welcome"
          className="chunky-btn chunky-btn-secondary mt-4 w-full"
        >
          {t.backToStart(lang)}
        </Link>
      </WelcomeScreen>
    </>
  );
}

LiveCodePage.getLayout = (page: React.ReactElement) => page;

export default LiveCodePage;
