import { useState } from 'preact/hooks';
import { ConversationList, ConversationSheet } from '../../../shared/conversation/Conversations';
import type { ChatThread } from '../../../shared/conversation/logic';
import { Button, Card } from '../../../shared/ui';
import { useT } from '../../../shared/i18n';
import type { SendActions } from '../useSendApp';

/**
 * 2026-12-22 — EVERY CHAT IN ONE PLACE (the owner: "There is space for messages in the Send App"). A chat with a shop is
 * started from its parcel (My parcels › the parcel › Message the shop); before this tab, once the bell's notice was gone the
 * only way back to it was that parcel again. Here are all of this person's chats, the latest first; one tap opens it.
 */
export function MessagesScreen({ actions, onRead }: { actions: Pick<SendActions, 'chatApi' | 'go'>; onRead?: () => void }) {
  const t = useT();
  const [thread, setThread] = useState<ChatThread | null>(null);
  // Closing a chat reads the list again: what was unread in it is read now.
  const [tick, setTick] = useState(0);
  return (
    <div class="scr" data-send-messages>
      <h1 class="scr__title">{t('send.messages.title')}</h1>
      <Card>
        <ConversationList api={actions.chatApi} refreshKey={tick} onOpen={setThread} emptyText={t('send.messages.none')} />
        <Button variant="outline" onClick={() => actions.go('parcels')}>
          {t('send.messages.toParcels')}
        </Button>
      </Card>
      <ConversationSheet
        api={actions.chatApi}
        thread={thread}
        onClose={() => {
          setThread(null);
          setTick((n) => n + 1);
          // The tab's count too: what was waiting in it is read now.
          onRead?.();
        }}
      />
    </div>
  );
}
