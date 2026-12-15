import { expect, test, type Page } from '@playwright/test';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const URL = pathToFileURL(path.resolve('dist-single/simulador-cappo-200.html')).href;

/** Simula o site publicado (version.json); por padrão, uma versão antiga = sem aviso de atualização. */
let published = '2000-01-01T00:00:00.000Z';
test.beforeEach(async ({ page }) => {
  published = '2000-01-01T00:00:00.000Z';
  await page.route('https://brunoambaltas.github.io/**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify({ build: published }),
    }),
  );
});

function watchErrors(page: Page) {
  const errs: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  page.on('pageerror', (e) => errs.push(String(e)));
  return errs;
}

async function fresh(page: Page) {
  await page.goto(URL);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
}

async function powerOn(page: Page) {
  await page.getByTestId('power').click();
  await page.getByRole('button', { name: /Tela de abertura/ }).click();
  await expect(page.getByTestId('cappo-screen')).toHaveAttribute('data-screen', 'home');
}

const screen = (page: Page) => page.getByTestId('cappo-screen');

async function backHome(page: Page) {
  for (let i = 0; i < 8; i++) {
    const id = await screen(page).getAttribute('data-screen');
    if (id === 'home') return;
    const esc = screen(page).getByRole('button', { name: 'ESC', exact: true });
    const back = screen(page).locator('.s-title .back');
    const sair = screen(page).getByRole('button', { name: 'Sair', exact: true });
    if (await esc.count()) await esc.first().click();
    else if (await back.count()) await back.first().click();
    else if (await sair.count()) await sair.first().click();
    else if (id === 'graph') await screen(page).getByRole('button', { name: 'BACK' }).click();
    else if (id === 'help') await screen(page).getByRole('button', { name: 'Home' }).click();
    else break;
  }
}

test('HTML único abre offline, liga o CAPPO e não há erros no console', async ({ page }) => {
  const errs = watchErrors(page);
  await fresh(page);
  await expect(page.getByRole('heading', { name: /Simulador CAPPO 200/ })).toBeVisible();
  await powerOn(page);
  await expect(screen(page).getByRole('button', { name: 'Editar cabeçalho' })).toHaveText('CAPPO 200');
  await expect(screen(page)).toBeVisible();
  // desligar
  await page.getByTestId('power').click();
  await expect(screen(page).getByText('DESLIGANDO O INSTRUMENTO')).toBeVisible();
  expect(errs).toEqual([]);
});

test('negativo do termopar no borne 4: alerta, Desfazer remove o cabo e pisca o borne 3', async ({
  page,
}) => {
  await fresh(page);
  await page.getByRole('button', { name: 'Adicionar Termopar' }).click();
  await page.getByRole('button', { name: 'Fio negativo (vermelho, ANSI)' }).click();
  await page.locator('[data-ref="cappo:in4"]').click();
  const dlg = page.getByRole('alertdialog');
  await expect(dlg).toContainText('Negativo do termopar no borne errado');
  await expect(page.locator('[data-wire]')).toHaveCount(1);
  await dlg.getByRole('button', { name: 'Desfazer esta ligação' }).click();
  await expect(page.locator('[data-wire]')).toHaveCount(0);
  await expect(page.locator('[data-ref="cappo:in3"]')).toHaveClass(/flash/);
});

test('plugue no lugar errado é recusado com explicação', async ({ page }) => {
  await fresh(page);
  await page.getByRole('button', { name: 'Adicionar Módulo de pressão CP' }).click();
  await page.getByRole('button', { name: /Plugue do módulo/ }).click();
  await page.locator('[data-ref="cappo:in1"]').click();
  await expect(page.getByRole('alertdialog')).toContainText('CP1 ou CP2');
  await expect(page.locator('[data-wire]')).toHaveCount(0);
});

test('cenário 3 completo: ≈ 12,02 mA e Assistente sem erros', async ({ page }) => {
  await fresh(page);
  await page.getByRole('tab', { name: 'Cenários' }).click();
  await page.locator('.scen').nth(2).getByRole('button', { name: 'Ligações + configurar CAPPO' }).click();
  await expect(page.getByTestId('ch1').getByTestId('value')).toContainText(/12\.01[0-9]{2}/);
  await expect(page.getByTestId('assistente').locator('[data-nivel="erro"]')).toHaveCount(0);
});

test('os 23 cenários montam sem erro no Assistente', async ({ page }) => {
  test.setTimeout(120_000);
  const errs = watchErrors(page);
  await fresh(page);
  await page.getByRole('tab', { name: 'Cenários' }).click();
  await expect(page.locator('.scen')).toHaveCount(23);
  for (let i = 0; i < 23; i++) {
    await page.locator('.scen').nth(i).getByRole('button', { name: 'Ligações + configurar CAPPO' }).click();
    await page.waitForTimeout(300);
    await expect(page.getByTestId('assistente').locator('[data-nivel="erro"]')).toHaveCount(0);
    if (await page.getByRole('tab', { name: 'Cenários' }).isHidden())
      await page.getByRole('button', { name: 'Abrir painel' }).click();
  }
  expect(errs).toEqual([]);
});

test('teclado numérico rejeita valor fora dos limites', async ({ page }) => {
  await fresh(page);
  await page.getByRole('tab', { name: 'Cenários' }).click();
  await page.locator('.scen').nth(6).getByRole('button', { name: 'Ligações + configurar CAPPO' }).click();
  await page.getByTestId('ch2').click();
  for (const k of ['9', '9']) await screen(page).getByRole('button', { name: k, exact: true }).click();
  await screen(page).getByRole('button', { name: 'Confirmar (E)' }).click();
  await expect(screen(page).getByRole('alert')).toHaveText('FORA DOS LIMITES');
  await screen(page).getByRole('button', { name: 'C', exact: true }).click();
  for (const k of ['1', '6']) await screen(page).getByRole('button', { name: k, exact: true }).click();
  await screen(page).getByRole('button', { name: 'Confirmar (E)' }).click();
  await expect(page.getByTestId('ch2')).toContainText('16.0000');
  await expect(page.getByText('16,00 mA → 75 %')).toBeVisible();
});

test('todos os ícones dos menus navegam sem erro no console', async ({ page }) => {
  test.setTimeout(240_000);
  const errs = watchErrors(page);
  await fresh(page);
  await powerOn(page);
  let n = 0;
  for (const which of ['ENTRADA', 'SAÍDA', 'CONFIG'] as const) {
    for (let pg = 0; pg < 2; pg++) {
      const open = async () => {
        await screen(page).locator('.s-foot').getByRole('button', { name: which }).click();
        if (pg) await screen(page).getByRole('button', { name: 'Próxima página' }).click();
      };
      await open();
      const icons = await screen(page)
        .locator('[data-icon]')
        .evaluateAll((els) => els.map((e) => e.getAttribute('data-icon')));
      await backHome(page);
      for (const id of icons) {
        await open();
        await screen(page).locator(`[data-icon="${id}"]`).click();
        // percorre um nível: escolhe a 1ª opção de lista/diálogo, se houver
        if ((await screen(page).getAttribute('data-screen')) === 'list')
          await screen(page).locator('.s-list button').first().click();
        if ((await screen(page).getAttribute('data-screen')) === 'dialog')
          await screen(page).locator('.opts button').first().click();
        await backHome(page);
        await expect(screen(page)).toHaveAttribute('data-screen', 'home');
        n++;
      }
    }
  }
  expect(n).toBe(12 + 14 + 14);
  // ajuda por toque longo
  await screen(page).locator('.s-foot').getByRole('button', { name: 'CONFIG' }).click();
  await screen(page).locator('[data-icon="cfg:colors"]').hover();
  await page.mouse.down();
  await page.waitForTimeout(1700);
  await page.mouse.up();
  await expect(screen(page)).toHaveAttribute('data-screen', 'help');
  await screen(page).getByRole('button', { name: 'Home' }).click();
  await expect(screen(page)).toHaveAttribute('data-screen', 'home');
  expect(errs).toEqual([]);
});

test('proteção por senha bloqueia ícone @mobile', async ({ page }) => {
  await fresh(page);
  await powerOn(page);
  await page.getByRole('button', { name: 'Centralizar a tela do CAPPO' }).click();
  await screen(page).locator('.s-foot').getByRole('button', { name: 'CONFIG' }).click();
  await screen(page).getByRole('button', { name: 'Próxima página' }).click();
  await screen(page).locator('[data-icon="cfg:protection"]').click();
  for (const k of '1234') await screen(page).getByRole('button', { name: k, exact: true }).click();
  await screen(page).getByRole('button', { name: 'Confirmar (E)' }).click();
  await screen(page)
    .getByRole('button', { name: /E · TERMOPAR/i })
    .click();
  await expect(screen(page).getByRole('button', { name: /E · TERMOPAR/i })).toContainText('BLOQ');
  // ícone bloqueado mostra "ÍCONE PROTEGIDO"
  await screen(page).locator('.s-title .back').click();
  await screen(page).getByRole('button', { name: 'Sair', exact: true }).click();
  await screen(page).locator('.s-foot').getByRole('button', { name: 'ENTRADA' }).click();
  await screen(page).locator('[data-icon="in:tc"]').click();
  await expect(screen(page).getByRole('status')).toHaveText('ÍCONE PROTEGIDO');
  await screen(page).getByRole('button', { name: 'Sair', exact: true }).click();
  await screen(page).locator('.s-foot').getByRole('button', { name: 'CONFIG' }).click();
  await screen(page).getByRole('button', { name: 'Próxima página' }).click();
  await screen(page).locator('[data-icon="cfg:protection"]').click();
  for (const k of '1234') await screen(page).getByRole('button', { name: k, exact: true }).click();
  await screen(page).getByRole('button', { name: 'Confirmar (E)' }).click();
  await expect(screen(page).getByRole('button', { name: /E · TERMOPAR/i })).toContainText('BLOQ');
});

test('layout de celular 390×780: gaveta, cenário e tela do CAPPO @mobile', async ({ page }) => {
  const errs = watchErrors(page);
  await page.setViewportSize({ width: 390, height: 780 });
  await fresh(page);
  await page.getByRole('button', { name: 'Abrir painel' }).click();
  await page.getByRole('tab', { name: 'Cenários' }).click();
  await page.locator('.scen').first().getByRole('button', { name: 'Ligações + configurar CAPPO' }).click();
  await expect(page.locator('.side')).not.toHaveClass(/open/);
  await page.getByRole('button', { name: 'Centralizar a tela do CAPPO' }).click();
  await expect(screen(page)).toBeInViewport();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(overflow).toBe(false);
  expect(errs).toEqual([]);
});

test('Meu kit: marcar equipamentos lista os testes possíveis e carrega o cenário', async ({ page }) => {
  const errs = watchErrors(page);
  await fresh(page);
  await page.getByRole('tab', { name: 'Meu kit' }).click();
  for (const n of ['Bomba manual de pressão', 'Módulo de pressão CP', 'Manômetro (sob teste)'])
    await page.locator('.kit-item', { hasText: n }).first().locator('input').check();
  const card = page.locator('.kit-scen', { hasText: 'Calibrar manômetro' });
  await expect(card).toBeVisible();
  await card.getByRole('button', { name: 'Treinar no simulador' }).click();
  await expect(page.getByTestId('assistente').locator('[data-nivel="erro"]')).toHaveCount(0);
  await expect(page.locator('[data-wire]')).toHaveCount(3);
  // persiste a seleção
  await page.reload();
  await page.getByRole('tab', { name: 'Meu kit' }).click();
  await expect(
    page.locator('.kit-item', { hasText: 'Manômetro (sob teste)' }).locator('input'),
  ).toBeChecked();
  expect(errs).toEqual([]);
});

test('Config › Probe no estilo do manual: TIPO TC S + RJ, salvar e ler o termopar padrão', async ({
  page,
}) => {
  const errs = watchErrors(page);
  await fresh(page);
  await page.getByRole('tab', { name: 'Cenários' }).click();
  await page
    .locator('.scen', { hasText: 'Termopar padrão tipo S' })
    .getByRole('button', { name: 'Ligações + configurar CAPPO' })
    .click();
  await expect(page.getByTestId('assistente').locator('[data-nivel="erro"]')).toHaveCount(0);
  await expect(page.getByTestId('ch1').getByTestId('value')).toContainText(/^\s*600\.0/);
  // muda PROBE 3 para TC S pelo menu e salva
  await page.getByRole('button', { name: 'Centralizar a tela do CAPPO' }).click();
  await screen(page).locator('.s-foot').getByRole('button', { name: 'CONFIG' }).click();
  await screen(page).locator('[data-icon="cfg:probe"]').click();
  await screen(page).getByRole('button', { name: 'PROBE 3' }).click();
  await screen(page).getByRole('button', { name: 'TIPO' }).click();
  await screen(page).getByRole('button', { name: 'TC S' }).click();
  await screen(page).getByRole('button', { name: 'INTERNA' }).click();
  await expect(screen(page).locator('.probe-sum')).toContainText('TC S Rj Interna');
  await screen(page).locator('.probe-grid').getByRole('button', { name: 'Sair' }).click();
  await expect(screen(page)).toContainText('DESEJA SALVAR AS ALTERAÇÕES?');
  await screen(page).getByRole('button', { name: 'SIM' }).click();
  // Entrada › Probe › PROBE 3: tipo certo, mas coeficientes ≠ certificado → aviso
  await backHome(page);
  await screen(page).locator('.s-foot').getByRole('button', { name: 'ENTRADA' }).click();
  await screen(page).locator('[data-icon="in:probe"]').click();
  await screen(page).getByRole('button', { name: 'PROBE 3' }).click();
  await expect(screen(page)).toHaveAttribute('data-screen', 'home');
  await expect(page.getByTestId('assistente')).toContainText('Coeficientes do PROBE 3');
  expect(errs).toEqual([]);
});

test('indicador TC K pela SAÍDA: borne coberto por cabo ainda recebe o toque e não há alerta falso', async ({
  page,
}) => {
  const errs = watchErrors(page);
  await fresh(page);
  await page.getByRole('tab', { name: 'Cenários' }).click();
  await page
    .locator('.scen', { hasText: '6. Testar indicador' })
    .getByRole('button', { name: 'Só equipamentos' })
    .click();
  await page.getByRole('combobox', { name: 'Entrada do indicador' }).selectOption('TC');
  await page.locator('[data-ref="ti1:i+"]').click();
  await page.locator('[data-ref="cappo:out2"]').click({ force: true });
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await page.locator('[data-ref="ti1:i-"]').click();
  // o 1º cabo passa por cima do borne 3: o toque deve ir para o borne
  await page.locator('[data-ref="cappo:out3"]').click({ force: true });
  await expect(page.locator('[data-wire]')).toHaveCount(2);
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await powerOn(page);
  await screen(page).locator('.s-foot').getByRole('button', { name: 'SAÍDA' }).click();
  await screen(page).locator('[data-icon="out:tc"]').click();
  await screen(page).getByRole('button', { name: 'TIPO K' }).click();
  await screen(page).getByRole('button', { name: 'INTERNA' }).click();
  await expect(page.getByTestId('assistente')).toContainText('Indicador recebendo simulação');
  expect(errs).toEqual([]);
});

test('indicador Pt100 pela SAÍDA (3 → 1): liga nas duas ordens e acompanha 0/100/200 °C', async ({
  page,
}) => {
  const errs = watchErrors(page);
  for (const order of [
    ['i+', 'out3', 'i-', 'out1'],
    ['i-', 'out1', 'i+', 'out3'],
  ]) {
    await fresh(page);
    await page.getByRole('tab', { name: 'Cenários' }).click();
    await page
      .locator('.scen', { hasText: '6. Testar indicador' })
      .getByRole('button', { name: 'Só equipamentos' })
      .click();
    for (let i = 0; i < 4; i += 2) {
      await page.locator(`[data-ref="ti1:${order[i]}"]`).click();
      await page.locator(`[data-ref="cappo:${order[i + 1]}"]`).click({ force: true });
      await expect(page.getByRole('alertdialog')).toHaveCount(0);
    }
    await expect(page.locator('[data-wire]')).toHaveCount(2);
    await powerOn(page);
    await screen(page).locator('.s-foot').getByRole('button', { name: 'SAÍDA' }).click();
    await screen(page).locator('[data-icon="out:rtd"]').click();
    const lcd = page.locator('.dev').filter({ hasText: 'Indicador' }).locator('.lcd');
    for (const v of ['0', '100', '200']) {
      await page.getByTestId('ch2').click();
      await screen(page).getByRole('button', { name: 'C', exact: true }).click();
      for (const k of v) await screen(page).getByRole('button', { name: k, exact: true }).click();
      await screen(page).getByRole('button', { name: 'Confirmar (E)' }).click();
      await expect(lcd).toContainText(`${v},0`);
    }
    await expect(page.getByTestId('assistente')).toContainText('Indicador recebendo simulação');
  }
  expect(errs).toEqual([]);
});

test('indicador Pt100 a 3 fios: sem o 3º fio mostra OPEN; com os dois vermelhos no borne 3 lê 0/100/200 °C', async ({
  page,
}) => {
  const errs = watchErrors(page);
  await fresh(page);
  await page.getByRole('tab', { name: 'Cenários' }).click();
  await page
    .locator('.scen', { hasText: '22. Testar indicador' })
    .getByRole('button', { name: 'Só equipamentos' })
    .click();
  await powerOn(page);
  await screen(page).locator('.s-foot').getByRole('button', { name: 'SAÍDA' }).click();
  await screen(page).locator('[data-icon="out:rtd"]').click();
  const lcd = page.locator('.dev').filter({ hasText: 'Indicador' }).locator('.lcd');
  for (const [a, b] of [
    ['i+', 'out3'],
    ['i-', 'out1'],
  ]) {
    await page.locator(`[data-ref="ti1:${a}"]`).click();
    await page.locator(`[data-ref="cappo:${b}"]`).click({ force: true });
    await expect(page.getByRole('alertdialog')).toHaveCount(0);
  }
  await expect(lcd).toContainText('OPEN');
  await expect(page.getByTestId('assistente')).toContainText('falta o 3º fio');
  await page.locator('[data-ref="ti1:ia"]').click();
  await page.locator('[data-ref="cappo:out3"]').click({ force: true });
  await expect(page.locator('[data-wire]')).toHaveCount(3);
  for (const v of ['0', '100', '200']) {
    await page.getByTestId('ch2').click();
    await screen(page).getByRole('button', { name: 'C', exact: true }).click();
    for (const k of v) await screen(page).getByRole('button', { name: k, exact: true }).click();
    await screen(page).getByRole('button', { name: 'Confirmar (E)' }).click();
    await expect(lcd).toContainText(`${v},0`);
  }
  await expect(page.getByTestId('assistente')).toContainText('Indicador recebendo simulação');
  expect(errs).toEqual([]);
});

test('aviso de nova versão ao abrir: Mais tarde fecha; botão Verificar mostra data de Brasília', async ({
  page,
}) => {
  const errs = watchErrors(page);
  published = '2030-01-01T12:00:00.000Z';
  await page.goto(URL);
  const dlg = page.getByRole('alertdialog').filter({ hasText: 'Nova versão disponível' });
  await expect(dlg).toContainText('01/01/2030 às 09:00 (horário de Brasília)');
  await expect(dlg.getByRole('button', { name: 'Atualizar agora' })).toBeVisible();
  await dlg.getByRole('button', { name: 'Mais tarde' }).click();
  await expect(dlg).toHaveCount(0);
  published = '2000-01-01T00:00:00.000Z';
  await page.getByRole('tab', { name: 'Como usar' }).click();
  await page.getByRole('button', { name: 'Verificar atualização' }).click();
  await expect(page.locator('.update-msg')).toContainText('Você já está na versão mais recente');
  await expect(page.locator('.update-msg')).toContainText('(horário de Brasília)');
  expect(errs).toEqual([]);
});

test('Como usar tem o link Baixar manual do CAPPO 200 (PDF do site)', async ({ page }) => {
  await page.goto(URL);
  await page.getByRole('tab', { name: 'Como usar' }).click();
  const a = page.getByRole('link', { name: /Baixar manual do CAPPO 200/ });
  await expect(a).toBeVisible();
  await expect(a).toHaveAttribute(
    'href',
    'https://brunoambaltas.github.io/simulador-cappo-200/Manual_CAPPO_200.pdf',
  );
});

test('busca e favoritos: digitar o que quer fazer, marcar ☆ e ver em Meus favoritos', async ({ page }) => {
  const errs = watchErrors(page);
  await fresh(page);
  const box = page.getByRole('searchbox', { name: 'Buscar o que você quer fazer' });
  await box.fill('calibrar transmissor pt100 3 fios');
  const card = page.locator('.scen', { hasText: '23. Calibrar transmissor com Pt100 a 3 fios' });
  await expect(card).toBeVisible();
  await card.getByRole('button', { name: /Marcar .* como favorito/ }).click();
  await card.getByRole('button', { name: 'Ligações + configurar CAPPO' }).click();
  await expect(page.locator('[data-wire]')).toHaveCount(5);
  await page.getByRole('button', { name: 'Limpar busca' }).click();
  await page.getByRole('tab', { name: 'Cenários' }).click();
  await expect(page.locator('.fav-list')).toContainText('Meus favoritos (1)');
  await expect(page.locator('.fav-list .scen').first()).toContainText('23. Calibrar transmissor');
  // favorito fica guardado ao reabrir
  await page.reload();
  await page.getByRole('tab', { name: 'Cenários' }).click();
  await expect(page.locator('.fav-list')).toContainText('Meus favoritos (1)');
  await box.fill('xyz');
  await expect(page.locator('.search-empty')).toBeVisible();
  await page.locator('.chips button', { hasText: 'manômetro' }).click();
  await expect(page.locator('.scen', { hasText: '13. Calibrar manômetro' })).toBeVisible();
  expect(errs).toEqual([]);
});

test('modo guiado: passo a passo com "Me mostra" até concluir o cenário 22', async ({ page }) => {
  const errs = watchErrors(page);
  await fresh(page);
  await page.getByRole('tab', { name: 'Cenários' }).click();
  const card = page.locator('.scen', { hasText: '22.' });
  await card.getByRole('button', { name: /Modo guiado/ }).click();
  const guia = page.getByTestId('guia');
  await expect(guia).toContainText('Passo 1 de');
  await expect(guia).toContainText('Ligue “RTD A” do Indicador');
  await expect(page.locator('[data-wire]')).toHaveCount(0);
  // fios e liga: "Fazer por mim"; na tela do CAPPO: "Me mostra" toca sozinho, um botão por vez
  for (let n = 0; n < 4; n++) await guia.getByRole('button', { name: 'Fazer por mim' }).click();
  await expect(guia).toContainText('Escolha a função da Saída: SAÍDA › TERMO RESISTÊNCIA');
  await expect(page.locator('.guide-tap')).toHaveCount(1);
  await expect(page.getByTestId('guia-dica')).toContainText('Toque em SAÍDA');
  await guia.getByRole('button', { name: 'Me mostra' }).click();
  await expect(guia).toContainText('digite 0 °C', { timeout: 10_000 });
  await guia.getByRole('button', { name: 'Me mostra' }).click();
  await expect(guia.getByRole('button', { name: 'Concluir' })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId('ch2')).toContainText('0.0');
  await expect(page.locator('[data-wire]')).toHaveCount(3);
  await expect(page.getByTestId('assistente').locator('[data-nivel="erro"]')).toHaveCount(0);
  await guia.getByRole('button', { name: 'Concluir' }).click();
  await expect(guia).toContainText('Parabéns');
  await guia.getByRole('button', { name: 'Fechar' }).click();
  await expect(guia).toHaveCount(0);
  expect(errs).toEqual([]);
});

test('modo guiado: ligação feita à mão também avança o passo', async ({ page }) => {
  await fresh(page);
  await page.getByRole('tab', { name: 'Cenários' }).click();
  await page
    .locator('.scen', { hasText: '22.' })
    .getByRole('button', { name: /Modo guiado/ })
    .click();
  const guia = page.getByTestId('guia');
  await expect(guia).toContainText('Passo 1 de');
  await expect(page.locator('[data-ref="cappo:out3"]')).toHaveClass(/flash/);
  await page.locator('[data-ref="ti1:i+"]').click();
  await page.locator('[data-ref="cappo:out3"]').click({ force: true });
  await expect(guia).toContainText('Passo 2 de');
  await expect(guia).toContainText('Muito bem');
  await guia.getByRole('button', { name: 'Fazer por mim' }).click();
  await expect(guia).toContainText('Passo 3 de');
  await guia.getByRole('button', { name: 'Sair do modo guiado' }).click();
  await expect(guia).toHaveCount(0);
});

test('favoritos também nos equipamentos', async ({ page }) => {
  await fresh(page);
  await page.getByRole('tab', { name: 'Equipamentos' }).click();
  await page
    .getByRole('button', { name: 'Marcar Indicador de temperatura de painel como favorito' })
    .first()
    .click();
  await expect(page.locator('.fav-list')).toContainText('Meus favoritos (1)');
  await page.reload();
  await page.getByRole('tab', { name: 'Equipamentos' }).click();
  await expect(page.locator('.fav-list')).toContainText('Indicador de temperatura');
});

test('com o CAPPO ligado, cada tecla da tela faz um bipe', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { beeps: number };
    w.beeps = 0;
    const orig = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (...a: Parameters<typeof orig>) {
      if (this.frequency.value === 2700) w.beeps++;
      return orig.apply(this, a);
    };
  });
  await fresh(page);
  await page.getByRole('tab', { name: 'Cenários' }).click();
  await page.locator('.scen').nth(6).getByRole('button', { name: 'Ligações + configurar CAPPO' }).click();
  const count = () => page.evaluate(() => (window as unknown as { beeps: number }).beeps);
  await page.getByTestId('ch2').click();
  await page.waitForTimeout(150);
  let before = await count();
  for (const k of ['1', '2', '3', 'C']) {
    await screen(page).getByRole('button', { name: k, exact: true }).click();
    await page.waitForTimeout(150);
    expect(await count()).toBe(++before);
  }
});

test('modo guiado nos 23 cenários: seguindo só o que pisca chega ao fim', async ({ page }) => {
  test.setTimeout(300_000);
  const errs = watchErrors(page);
  await fresh(page);
  await page.getByRole('tab', { name: 'Cenários' }).click();
  const guia = page.getByTestId('guia');
  for (let i = 0; i < 23; i++) {
    await page
      .locator('.scen')
      .nth(i)
      .getByRole('button', { name: /Modo guiado/ })
      .click();
    await expect(guia).toContainText('Passo 1 de');
    let taps = 0;
    for (let n = 0; n < 400; n++) {
      if (await guia.getByRole('button', { name: 'Concluir' }).isVisible()) break;
      const text = (await guia.locator('.guide-text').textContent()) ?? '';
      if (
        text.startsWith('Ligue “') ||
        text.startsWith('Ligue a') ||
        text.startsWith('Encaixe') ||
        text.startsWith('Coloque um jumper') ||
        /^Ligue .* ao /.test(text)
      ) {
        // fios: o teste de fios já é feito em outro lugar; aqui foca na tela do CAPPO
        await guia.getByRole('button', { name: 'Fazer por mim' }).click();
      } else {
        const tapEl = page.locator('.guide-tap');
        await expect(tapEl, `cenário ${i + 1}: nada piscando em “${text}”`).toHaveCount(1, { timeout: 3000 });
        await tapEl.click();
        taps++;
      }
      await page.waitForTimeout(60);
    }
    await expect(guia.getByRole('button', { name: 'Concluir' }), `cenário ${i + 1}`).toBeVisible();
    expect(taps, `cenário ${i + 1}`).toBeGreaterThan(1);
    await expect(
      page.getByTestId('assistente').locator('[data-nivel="erro"]'),
      `cenário ${i + 1}`,
    ).toHaveCount(0);
    await guia.getByRole('button', { name: 'Concluir' }).click();
    await guia.getByRole('button', { name: 'Fechar' }).click();
    if (await page.getByRole('tab', { name: 'Cenários' }).isHidden())
      await page.getByRole('button', { name: 'Abrir painel' }).click();
  }
  expect(errs).toEqual([]);
});
