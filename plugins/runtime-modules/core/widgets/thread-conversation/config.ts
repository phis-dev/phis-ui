import { resolvePhiCmsWidgetPluginKey } from "../../../../../constants/cms-widget-types";
import type { PhiCmsWidgetPlugin } from "../../../../../types";
import { PHI_SIGNAL_VALUE_SCHEMAS } from "../../../../../types/signals";
import { parsePhiThreadWidgetConfig, type PhiThreadWidgetConfig } from "../thread-widget-config";

/**
 * One conversation, read.
 *
 * The widget all three Modules share. A Support ticket's messages, a group's conversation and a note
 * from a colleague are the same thing read the same way -- the same attachment rules, the same withheld
 * notes, the same composer beneath it. What differs between them is the listing that led here, and a
 * listing is where a way of working belongs ([THREADS.md](../../../../../../phis-server/design/THREADS.md)
 * section 13).
 *
 * It holds no conversation of its own either. Which one it shows arrives as a runtime signal or as
 * `?thread=` on the address, and the one it opened itself it announces -- which is what makes the
 * composer beside it live.
 */
export const PHI_THREAD_CONVERSATION_WIDGET_DEFINITION = {
  kind: "widget",
  pluginKey: resolvePhiCmsWidgetPluginKey("thread-conversation"),
  typeKey: "thread-conversation",
  // Across its slot and as tall as what it says: a conversation reads at the width it is given.
  slotSizePolicy: "fill-inline",
  title: "Conversation",
  description: "Reads the selected conversation: its messages, who wrote them, and what hangs on them.",
  category: "content",
  /*
   * What it is told, and the one thing it says back.
   *
   * `select` and `reload` are two capabilities rather than one because they mean different things to
   * whoever listens: a selection switches conversation, a reload says the open one has moved on. Folded
   * into one action, every reload would put the composer beside it through a switch -- which clears the
   * reply somebody is halfway through.
   *
   * `opened` is announced only for a conversation this Widget opened by itself, which is the `?thread=`
   * case. It carries no channel, like every emit: where the announcement goes is the route's business.
   */
  runtimeSignals: {
    listens: [
      {
        id: "select",
        channel: "thread",
        action: "change",
        valueType: "json",
        valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.threadSelection,
      },
      {
        id: "reload",
        channel: "thread",
        action: "reload",
        valueType: "json",
        valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.threadSelection,
      },
    ],
    emits: [
      { id: "opened", action: "change", valueType: "json", valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.threadSelection },
      /*
       * The Reply action, as a row action says one: the thread is the row. Whatever opens the reply --
       * a dialog, a Form beside it -- reads the thread from there, the way a Form opens on a Table row.
       */
      { id: "reply", action: "activate", valueType: "json", valueSchema: PHI_SIGNAL_VALUE_SCHEMAS.tableAction },
      // The read marker moved: a listing that shows what is unread is told to read itself again.
      { id: "read", action: "activate", valueType: "none" },
    ],
  },
  fields: [
    { key: "reply", type: "boolean", label: "Offer a reply" },
    { key: "replyLabel", type: "string", label: "Reply label" },
    { key: "title", type: "string", label: "Heading" },
    { key: "emptyDescription", type: "string", label: "Text without a conversation" },
  ],
  parseConfig: parsePhiThreadWidgetConfig,
} satisfies Pick<
  PhiCmsWidgetPlugin<PhiThreadWidgetConfig>,
  | "kind" | "pluginKey" | "typeKey" | "slotSizePolicy" | "title" | "description" | "category"
  | "runtimeSignals" | "fields" | "parseConfig"
>;
