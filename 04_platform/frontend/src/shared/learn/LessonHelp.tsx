import { useHelpWords, useT } from '../i18n';
import { articleById } from '../guide/articles';
import { GuideArticles } from '../guide/GuideArticles';
import { Sheet } from '../ui';

/**
 * 2026-12-14 — "Read more in Help", from a lesson's situation: the one article of this app's help that says more about the
 * rule, in the sheet every help article opens in. The help's words come when the sheet opens, as they do for Help itself.
 */
export function LessonHelp({ article, onClose }: { article: string | null; onClose: () => void }) {
  const t = useT();
  const open = article !== null;
  const here = useHelpWords(open);
  const found = open && here ? articleById(article) : undefined;
  return (
    <Sheet open={open} onClose={onClose} title={t('guide.title')}>
      {found ? (
        <GuideArticles articles={[found]} />
      ) : (
        <p class="card__note" aria-busy="true">
          …
        </p>
      )}
    </Sheet>
  );
}
