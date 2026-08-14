import { App, Menu, PluginSettingTab, Setting, setIcon } from "obsidian";
import type FormatAidPlugin from "./main";

export type FormatterIndent = "no-indent" | "fullwidth-2";
export type FormatterParagraphSpacing = "no-blank" | "one-blank";

export interface FormatAidSettings {
  renderFirstLineIndent: boolean;
  renderParagraphSpacing: boolean;
  autoDoubleEnter: boolean;
  autoIndentNewParagraph: boolean;
  formatterIndent: FormatterIndent;
  formatterParagraphSpacing: FormatterParagraphSpacing;
}

export const DEFAULT_SETTINGS: FormatAidSettings = {
  renderFirstLineIndent: true,
  renderParagraphSpacing: true,
  autoDoubleEnter: false,
  autoIndentNewParagraph: false,
  formatterIndent: "no-indent",
  formatterParagraphSpacing: "no-blank",
};

interface SelectOption<T extends string> {
  value: T;
  label: string;
}

function addThemedSelect<T extends string>(
  setting: Setting,
  value: T,
  options: SelectOption<T>[],
  onChange: (value: T) => Promise<void>,
): void {
  const wrapper = setting.controlEl.createDiv({ cls: "format-aid-select" });
  const button = wrapper.createEl("button", {
    cls: "format-aid-select-trigger",
    attr: {
      type: "button",
      "aria-haspopup": "menu",
      "aria-label": setting.nameEl.textContent ?? "选择格式",
    },
  });
  const label = button.createSpan({ cls: "format-aid-select-label" });
  const icon = button.createSpan({ cls: "format-aid-select-icon" });
  setIcon(icon, "chevrons-up-down");

  const updateLabel = (nextValue: T): void => {
    label.setText(options.find((option) => option.value === nextValue)?.label ?? nextValue);
  };
  updateLabel(value);

  const openMenu = (): void => {
    const menu = new Menu();
    for (const option of options) {
      menu.addItem((item) =>
        item
          .setTitle(option.label)
          .setChecked(option.value === value)
          .onClick(async () => {
            value = option.value;
            updateLabel(value);
            await onChange(value);
          }),
      );
    }
    const bounds = button.getBoundingClientRect();
    menu.showAtPosition(
      { x: bounds.left, y: bounds.bottom + 4 },
      button.ownerDocument,
    );
  };

  button.addEventListener("click", openMenu);
  button.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowDown") return;
    event.preventDefault();
    openMenu();
  });
}

export class FormatAidSettingTab extends PluginSettingTab {
  constructor(app: App, private readonly plugin: FormatAidPlugin) {
    super(app, plugin);
  }

  display(): void {
    this.containerEl.empty();

    new Setting(this.containerEl)
      .setName("渲染段首空两格")
      .setDesc("在阅读、源码和实时阅览中，将普通正文的段首统一显示为两格；不会修改源文件。")
      .addToggle((toggle) =>
        toggle
          .setValue(this.plugin.settings.renderFirstLineIndent)
          .onChange(async (value) => {
            await this.plugin.changeSettings({ renderFirstLineIndent: value });
          }),
      );

    new Setting(this.containerEl)
      .setName("渲染段落间空一行")
      .setDesc("原文没有空行或只有一个空行时，统一显示一个空行；更多空行按原文显示。")
      .addToggle((toggle) =>
        toggle
          .setValue(this.plugin.settings.renderParagraphSpacing)
          .onChange(async (value) => {
            await this.plugin.changeSettings({ renderParagraphSpacing: value });
          }),
      );

    new Setting(this.containerEl)
      .setName("回车自动增加一个空行")
      .setDesc("在普通正文中按一次回车，自动插入两个换行；在空行中仍只插入一个。")
      .addToggle((toggle) =>
        toggle
          .setValue(this.plugin.settings.autoDoubleEnter)
          .onChange(async (value) => {
            await this.plugin.changeSettings({ autoDoubleEnter: value });
          }),
      );

    new Setting(this.containerEl)
      .setName("新段自动补两个全角空格")
      .setDesc("在普通正文中新建段落时，在新段开头写入两个全角空格。")
      .addToggle((toggle) =>
        toggle
          .setValue(this.plugin.settings.autoIndentNewParagraph)
          .onChange(async (value) => {
            await this.plugin.changeSettings({ autoIndentNewParagraph: value });
          }),
      );

    new Setting(this.containerEl).setName("右键格式化标准").setHeading();

    const indentSetting = new Setting(this.containerEl)
      .setName("段首格式")
      .setDesc("应用“格式化文本”时使用的段首格式。");
    addThemedSelect(
      indentSetting,
      this.plugin.settings.formatterIndent,
      [
        { value: "no-indent", label: "不空格" },
        { value: "fullwidth-2", label: "两个全角空格" },
      ],
      async (value: FormatterIndent) => {
        await this.plugin.changeSettings({ formatterIndent: value });
      },
    );

    const paragraphSetting = new Setting(this.containerEl)
      .setName("段落间格式")
      .setDesc("应用“格式化文本”时，移除段间空行或统一保留恰好一行。");
    addThemedSelect(
      paragraphSetting,
      this.plugin.settings.formatterParagraphSpacing,
      [
        { value: "no-blank", label: "不空行" },
        { value: "one-blank", label: "空一行" },
      ],
      async (value: FormatterParagraphSpacing) => {
        await this.plugin.changeSettings({ formatterParagraphSpacing: value });
      },
    );
  }
}
