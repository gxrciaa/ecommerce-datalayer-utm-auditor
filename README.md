# E-commerce DataLayer & UTM Auditor

Extensão para Google Chrome (**Manifest V3**) desenvolvida para auditoria em tempo real de implementações **GA4 E-commerce** e persistência de parâmetros de campanha (**UTMs / Click IDs**) em lojas virtuais.

## Problema Resolvido
Durante implantações de tagueamento, migrações de plataforma e investigações de discrepância de dados, validar eventos diretamente pelo console ou aguardar o processamento do GA4 consome tempo. Esta extensão intercepta os disparos na camada de dados em tempo real, normaliza diferentes padrões de mercado e valida automaticamente o schema oficial do GA4.

## Funcionalidades
- **Captura em Tempo Real (`Main World`):** Intercepta chamadas ao `window.dataLayer.push` com proteção contra reatribuição e sobrescrita de métodos pelo Google Tag Manager (`gtm.js`).
- **Suporte Multi-Plataforma e Multi-Formato:**
  - **Padrão `dataLayer` clássico** (`{ event, ecommerce }`) utilizado em lojas **VTEX** e **Wake**.
  - **Padrão `gtag` (`Arguments`)** (`["event", "view_item", { ... }]`) utilizado nativamente em lojas **Shopify**.
- **Validação Automática de Schema GA4 E-commerce:**
  - Verifica eventos do funil (`view_item_list`, `select_item`, `view_item`, `add_to_cart`, `remove_from_cart`, `view_cart`, `begin_checkout`, `add_shipping_info`, `add_payment_info`, `purchase`).
  - Valida presença e tipagem de `currency`, `value` numérico, array `items` não vazio (`item_id`/`id` ou `item_name`/`name`) e alerta sobre ausência ou duplicidade de `transaction_id` em eventos `purchase`.
- **Persistência de UTMs e Click IDs:** Captura e exibe `utm_source`, `utm_medium`, `utm_campaign`, `utm_term`, `utm_content`, `gclid`, `fbclid`, `ttclid` e `msclkid`.
- **Isolamento por Domínio (`origin`):** Segrega eventos e parâmetros capturados por origem da aba ativa, evitando mistura de logs durante auditorias simultâneas em múltiplos sites.

## Arquitetura Técnica
- `manifest.json`: Configuração Manifest V3 (`document_start`, `web_accessible_resources`, `storage`, `tabs`).
- `inject.js`: Script injetado no contexto da página (*Main World*) para interceptar `dataLayer.push`, serializar objetos `Arguments` e transmitir payloads via `window.postMessage`.
- `content.js`: Ponte entre o *Main World* e a extensão, responsável pela captura de parâmetros de URL e armazenamento segregado por `origin` no `chrome.storage.local`.
- `popup.html` / `popup.css` / `popup.js`: Interface de inspeção com normalização de payloads, validação de schema e visualização formatada em JSON.


## Como Instalar Localmente
1. Clone este repositório ou baixe o código-fonte em `.zip` e extraia os arquivos.
2. Abra o Google Chrome e acesse `chrome://extensions/`.
3. Ative o **Modo do desenvolvedor** no canto superior direito.
4. Clique em **Carregar sem compactação** (*Load unpacked*) e selecione a pasta raiz do projeto.
5. Acesse qualquer e-commerce, recarregue a página (`F5`) e clique no ícone da extensão para auditar.