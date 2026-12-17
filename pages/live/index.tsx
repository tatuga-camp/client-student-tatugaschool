import Head from "next/head";
import Link from "next/link";
// Keep the react-query barrel first (see pages/live/[key].tsx).
import { useGetLanguage } from "../../react-query";
import { JoinLiveQuiz } from "../../components/signin/JoinWithCode";
import { quizLiveLanguage as t } from "../../data/languages";

/**
 * /live with no code: the address the lobby screen tells students to open.
 * A form like /welcome, so it keeps the phone frame (a card on a computer);
 * only /live/<code> plays full screen.
 */
function LiveCodePage() {
  const lang = useGetLanguage().data ?? "en";
  return (
    <>
      <Head>
        <title>{t.pageTitle(lang)}</title>
      </Head>
      <main className="flex min-h-dvh w-full flex-col justify-center bg-white px-[18px] py-8 font-Anuphan text-icon-color">
        <JoinLiveQuiz standalone />
        <Link
          href="/welcome"
          className="chunky-btn chunky-btn-secondary mt-4 w-full"
        >
          {t.backToStart(lang)}
        </Link>
      </main>
    </>
  );
}

export default LiveCodePage;
