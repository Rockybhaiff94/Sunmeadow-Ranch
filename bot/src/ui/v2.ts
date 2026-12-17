import {
  ButtonStyle,
  ComponentType,
  InteractionCallbackType,
  MessageFlags,
  type V2ActionRow,
  type V2Button,
  type V2ChannelSelect,
  type V2Container,
  type V2ContainerChild,
  type V2Emoji,
  type V2MediaGallery,
  type V2MediaGalleryItem,
  type V2MessageComponent,
  type V2ModalLabel,
  type V2Section,
  type V2Separator,
  type V2StringSelect,
  type V2StringSelectOption,
  type V2TextDisplay,
  type V2TextInput,
  type V2Thumbnail,
  type V2UserSelect,
} from '../types';

export const RANCH_COLORS = {
  meadow: 0x5c8d46,
  soil: 0x8b5e34,
  gold: 0xd99b26,
  barn: 0xb84a39,
  sky: 0x4b83a6,
  slate: 0x58656e,
} as const;

export const MAX_V2_COMPONENTS = 40;
export const MAX_V2_TEXT_CHARS = 4000;

export function text(content: string): V2TextDisplay {
  return { type: ComponentType.TEXT_DISPLAY, content };
}

export function thumbnail(url: string, description?: string): V2Thumbnail {
  return {
    type: ComponentType.THUMBNAIL,
    media: { url },
    ...(description ? { description } : {}),
  };
}

export function section(
  texts: Array<string | V2TextDisplay>,
  accessory: V2Thumbnail | V2Button
): V2Section {
  const nodes = texts.slice(0, 3).map((t) => (typeof t === 'string' ? text(t) : t));
  return {
    type: ComponentType.SECTION,
    components: nodes.length > 0 ? nodes : [text('\u200b')],
    accessory,
  };
}

export function mediaGallery(items: V2MediaGalleryItem[]): V2MediaGallery {
  return {
    type: ComponentType.MEDIA_GALLERY,
    items: items.slice(0, 10),
  };
}

export function separator(divider = true, spacing: 1 | 2 = 1): V2Separator {
  return {
    type: ComponentType.SEPARATOR,
    divider,
    spacing,
  };
}

export function button(opts: {
  customId?: string;
  url?: string;
  label?: string;
  style?: number;
  emoji?: string | V2Emoji;
  disabled?: boolean;
}): V2Button {
  const style = opts.url ? ButtonStyle.LINK : opts.style ?? ButtonStyle.SECONDARY;
  const emoji = typeof opts.emoji === 'string' ? { name: opts.emoji } : opts.emoji;
  return {
    type: ComponentType.BUTTON,
    style,
    ...(opts.label ? { label: opts.label.slice(0, 80) } : {}),
    ...(opts.url ? { url: opts.url } : opts.customId ? { custom_id: opts.customId.slice(0, 100) } : {}),
    ...(emoji ? { emoji } : {}),
    ...(opts.disabled ? { disabled: true } : {}),
  };
}

export function actionRow(
  components: Array<V2Button | V2StringSelect | V2ChannelSelect | V2UserSelect>
): V2ActionRow {
  return {
    type: ComponentType.ACTION_ROW,
    components: components.slice(0, 5),
  };
}

export function stringSelect(opts: {
  customId: string;
  options: V2StringSelectOption[];
  placeholder?: string;
  minValues?: number;
  maxValues?: number;
  disabled?: boolean;
}): V2StringSelect {
  return {
    type: ComponentType.STRING_SELECT,
    custom_id: opts.customId.slice(0, 100),
    options: opts.options.slice(0, 25),
    ...(opts.placeholder ? { placeholder: opts.placeholder.slice(0, 150) } : {}),
    ...(opts.minValues !== undefined ? { min_values: opts.minValues } : {}),
    ...(opts.maxValues !== undefined ? { max_values: opts.maxValues } : {}),
    ...(opts.disabled ? { disabled: true } : {}),
  };
}

export function channelSelect(opts: {
  customId: string;
  channelTypes?: number[];
  placeholder?: string;
  minValues?: number;
  maxValues?: number;
  disabled?: boolean;
}): V2ChannelSelect {
  return {
    type: ComponentType.CHANNEL_SELECT,
    custom_id: opts.customId.slice(0, 100),
    ...(opts.channelTypes ? { channel_types: opts.channelTypes } : {}),
    ...(opts.placeholder ? { placeholder: opts.placeholder.slice(0, 150) } : {}),
    ...(opts.minValues !== undefined ? { min_values: opts.minValues } : {}),
    ...(opts.maxValues !== undefined ? { max_values: opts.maxValues } : {}),
    ...(opts.disabled ? { disabled: true } : {}),
  };
}

export function userSelect(opts: {
  customId: string;
  placeholder?: string;
  minValues?: number;
  maxValues?: number;
  disabled?: boolean;
}): V2UserSelect {
  return {
    type: ComponentType.USER_SELECT,
    custom_id: opts.customId.slice(0, 100),
    ...(opts.placeholder ? { placeholder: opts.placeholder.slice(0, 150) } : {}),
    ...(opts.minValues !== undefined ? { min_values: opts.minValues } : {}),
    ...(opts.maxValues !== undefined ? { max_values: opts.maxValues } : {}),
    ...(opts.disabled ? { disabled: true } : {}),
  };
}

export function container(
  components: V2ContainerChild[],
  opts?: { accentColor?: number; spoiler?: boolean }
): V2Container {
  return {
    type: ComponentType.CONTAINER,
    ...(opts?.accentColor !== undefined ? { accent_color: opts.accentColor } : { accent_color: RANCH_COLORS.meadow }),
    ...(opts?.spoiler ? { spoiler: true } : {}),
    components,
  };
}

export function textInput(opts: {
  customId: string;
  style?: 1 | 2;
  placeholder?: string;
  value?: string;
  minLength?: number;
  maxLength?: number;
  required?: boolean;
}): V2TextInput {
  return {
    type: ComponentType.TEXT_INPUT,
    custom_id: opts.customId.slice(0, 100),
    style: opts.style ?? 1,
    ...(opts.placeholder ? { placeholder: opts.placeholder.slice(0, 100) } : {}),
    ...(opts.value !== undefined ? { value: opts.value.slice(0, 4000) } : {}),
    ...(opts.minLength !== undefined ? { min_length: opts.minLength } : {}),
    ...(opts.maxLength !== undefined ? { max_length: opts.maxLength } : {}),
    ...(opts.required !== undefined ? { required: opts.required } : {}),
  };
}

export function modalLabel(
  label: string,
  component: V2TextInput | V2StringSelect,
  description?: string
): V2ModalLabel {
  return {
    type: ComponentType.LABEL,
    label: label.slice(0, 45),
    ...(description ? { description: description.slice(0, 100) } : {}),
    component,
  };
}

export function inspectV2Components(components: V2MessageComponent[]): {
  totalComponents: number;
  totalTextChars: number;
  nestedContainerFound: boolean;
} {
  let totalComponents = 0;
  let totalTextChars = 0;
  let nestedContainerFound = false;

  function walk(node: unknown, insideContainer: boolean): void {
    if (!node || typeof node !== 'object') return;
    const obj = node as Record<string, unknown>;
    totalComponents += 1;

    if (obj.type === ComponentType.CONTAINER) {
      if (insideContainer) nestedContainerFound = true;
      const children = Array.isArray(obj.components) ? obj.components : [];
      for (const ch of children) walk(ch, true);
      return;
    }

    if (obj.type === ComponentType.TEXT_DISPLAY && typeof obj.content === 'string') {
      totalTextChars += obj.content.length;
    }

    if (obj.accessory) walk(obj.accessory, insideContainer);
    if (Array.isArray(obj.components)) {
      for (const ch of obj.components) walk(ch, insideContainer);
    }
    if (Array.isArray(obj.items)) {
      for (const _item of obj.items) {
        totalComponents += 1;
      }
    }
  }

  for (const root of components) {
    walk(root, false);
  }

  return { totalComponents, totalTextChars, nestedContainerFound };
}

export function v2MessagePayload(
  components: V2MessageComponent[],
  opts?: { ephemeral?: boolean; suppressNotifications?: boolean }
): { flags: number; components: V2MessageComponent[] } {
  const stats = inspectV2Components(components);
  if (stats.nestedContainerFound) {
    throw new Error('Discord Components V2 does not allow nested Containers');
  }
  if (stats.totalComponents > MAX_V2_COMPONENTS) {
    throw new Error(`Components V2 limit exceeded: ${stats.totalComponents} > ${MAX_V2_COMPONENTS}`);
  }
  if (stats.totalTextChars > MAX_V2_TEXT_CHARS) {
    throw new Error(`Components V2 text limit exceeded: ${stats.totalTextChars} > ${MAX_V2_TEXT_CHARS}`);
  }

  let flags: number = MessageFlags.IS_COMPONENTS_V2;
  if (opts?.ephemeral) flags |= MessageFlags.EPHEMERAL;
  if (opts?.suppressNotifications) flags |= MessageFlags.SUPPRESS_NOTIFICATIONS;

  return {
    flags,
    components,
  };
}

export function v2InteractionReply(
  components: V2MessageComponent[],
  opts?: { ephemeral?: boolean; update?: boolean; suppressNotifications?: boolean }
) {
  return {
    type: opts?.update
      ? InteractionCallbackType.UPDATE_MESSAGE
      : InteractionCallbackType.CHANNEL_MESSAGE_WITH_SOURCE,
    data: v2MessagePayload(components, {
      ephemeral: opts?.ephemeral,
      suppressNotifications: opts?.suppressNotifications,
    }),
  };
}

export function v2ModalReply(opts: {
  customId: string;
  title: string;
  components: V2ModalLabel[];
}) {
  return {
    type: InteractionCallbackType.MODAL,
    data: {
      custom_id: opts.customId.slice(0, 100),
      title: opts.title.slice(0, 45),
      components: opts.components.slice(0, 5),
    },
  };
}

export function errorNoticeV2(title: string, detail: string) {
  return [
    container(
      [
        text(`### ${title}`),
        separator(true, 1),
        text(detail),
      ],
      { accentColor: RANCH_COLORS.barn }
    ),
  ];
}
