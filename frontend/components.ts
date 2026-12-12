import type {ActiveRoutingRule} from './rpc';

type Child = Node | string;
export type Attributes<Element extends HTMLElement = HTMLElement> = Record<
  string,
  unknown
> & {
  change?: (event: {target: Element}) => void;
  input?: (event: {target: Element}) => void;
};
export type CreateElement = <Tag extends keyof HTMLElementTagNameMap>(
  tag: Tag,
  attrs: Record<string, unknown>,
  children: Child[]
) => HTMLElementTagNameMap[Tag];

declare const _: ((label: string) => string) | undefined;

export function createComponents(element: CreateElement) {
  const translate = typeof _ === 'function' ? _ : (label: string) => label;
  function node<Tag extends keyof HTMLElementTagNameMap>(
    tag: Tag,
    attrs?: Attributes<HTMLElementTagNameMap[Tag]>,
    children?: Child[]
  ) {
    return element(tag, attrs || {}, children || []);
  }

  function text(
    tag: keyof HTMLElementTagNameMap,
    value: unknown,
    cls?: string
  ) {
    return node(tag, cls ? {class: cls} : {}, [
      value == null ? '' : String(value),
    ]);
  }

  function button(
    label: string,
    fn: () => unknown,
    cls?: string,
    attrs?: Attributes
  ) {
    return node(
      'button',
      Object.assign(
        {class: 'cbi-button ' + (cls || ''), click: fn, type: 'button'},
        attrs || {}
      ),
      [translate(label)]
    );
  }

  function input(
    placeholder: string,
    value?: string,
    type?: string,
    attrs?: Attributes<HTMLInputElement>
  ) {
    return node(
      'input',
      Object.assign(
        {
          class: 'vpn-input',
          placeholder: translate(placeholder),
          value: value || '',
          type: type || 'text',
        },
        attrs || {}
      )
    );
  }

  function select(
    options: string[][],
    value: string,
    attrs?: Attributes<HTMLSelectElement>
  ) {
    return node(
      'select',
      Object.assign(
        {class: 'vpn-input', 'aria-label': translate('Select value')},
        attrs || {}
      ),
      options.map((option) => {
        const optionAttrs: {value: string; selected?: boolean} = {
          value: option[0],
        };
        if (option[0] === value) {
          optionAttrs.selected = true;
        }
        return node('option', optionAttrs, [option[1]]);
      })
    );
  }

  function field(label: string, control: HTMLElement) {
    return node('label', {class: 'vpn-field'}, [
      text('span', translate(label)),
      control,
    ]);
  }

  function card(title: string, body: Child[], extra?: HTMLElement) {
    return node('section', {class: 'vpn-card'}, [
      node('div', {class: 'vpn-card-head'}, [
        text('h3', translate(title)),
        extra || '',
      ]),
      node('div', {class: 'vpn-card-body'}, body || []),
    ]);
  }

  function routingValue(value: unknown): string {
    if (Array.isArray(value)) {
      return value
        .map((item) => {
          return typeof item === 'string' ? item : JSON.stringify(item);
        })
        .join(', ');
    }
    return typeof value === 'string' ? value : (JSON.stringify(value) ?? '');
  }

  function activeRoutingRule(
    rule: ActiveRoutingRule,
    index: number,
    action: HTMLElement,
    editor: HTMLElement | null
  ) {
    const target =
      rule.outboundTag ||
      (rule.balancerTag
        ? 'balancer: ' + rule.balancerTag
        : 'no outbound target');
    const fields = [
      ['Domains', rule.domain],
      ['IP ranges', rule.ip],
      ['Ports', rule.port],
      ['Network', rule.network],
      ['Protocols', rule.protocol],
      ['Inbound', rule.inboundTag],
      ['Source', rule.source],
      ['Users', rule.user],
      ['Attributes', rule.attrs],
    ].filter((entry) => {
      return entry[1] != null && routingValue(entry[1]) !== '';
    });

    return node('section', {class: 'vpn-active-rule'}, [
      node('div', {class: 'vpn-active-rule-head'}, [
        node('strong', {}, [
          'Rule ' + (index + 1),
          rule.protected ? ' · Protected' : '',
        ]),
        node('div', {class: 'vpn-active-rule-tools'}, [
          text('span', '→ ' + target, 'vpn-active-rule-target'),
          action || '',
        ]),
      ]),
      fields.length
        ? node(
            'div',
            {class: 'vpn-active-rule-matches'},
            fields.map((entry) => {
              return text(
                'span',
                entry[0] + ': ' + routingValue(entry[1]),
                'vpn-active-rule-match'
              );
            })
          )
        : text('p', 'Matches all traffic', 'vpn-muted'),
      editor || '',
    ]);
  }

  function navigation<T extends string>(
    names: T[],
    active: T,
    selectTab: (name: T) => void
  ) {
    return node(
      'nav',
      {class: 'vpn-tabs', 'aria-label': translate('Vasle sections')},
      names.map((name, index) =>
        button(
          name,
          () => selectTab(name),
          active === name ? 'vpn-tab-active' : '',
          {
            'aria-current': active === name ? 'page' : 'false',
            keydown(event: KeyboardEvent) {
              if (
                event.altKey ||
                event.ctrlKey ||
                event.metaKey ||
                event.shiftKey
              )
                return;
              const direction =
                getComputedStyle(event.currentTarget as HTMLElement)
                  .direction === 'rtl'
                  ? -1
                  : 1;
              let next;
              switch (event.key) {
                case 'Home':
                  next = 0;
                  break;
                case 'End':
                  next = names.length - 1;
                  break;
                case 'ArrowLeft':
                  next = index - direction;
                  break;
                case 'ArrowRight':
                  next = index + direction;
                  break;
                default:
                  return;
              }
              event.preventDefault();
              selectTab(names[(next + names.length) % names.length]);
            },
          }
        )
      )
    );
  }

  return {
    navigation,
    node,
    text,
    button,
    input,
    select,
    field,
    card,
    routingValue,
    activeRoutingRule,
  };
}
