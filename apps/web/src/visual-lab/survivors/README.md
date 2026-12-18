# Miniaturas · C03

Dentro de Canvas, use `<SurvivorMiniature position={[0,0,0]} color="#6096bb" selected onClick={select}/>`. O guardião original mede 1,6 unidade. Use filhos para fornecer um modelo alternativo centrado em XZ. A base ocupa os primeiros 0,14 em Y. `yaw` em radianos. Escala padrão 1.

- Informe apenas posições confirmadas pelo motor. `onClick` envia intenção. Para grupos de até seis numa zona de lado 4, forneça `count` e `slot` a partir de zero. Ordene por ID estável.
- `selected` e `active` destacam a base. `name`, `health` e `actions` aparecem apenas se fornecidos. O overlay depende de Drei Html.
- `animation` aceita attack, interact ou damage. Mude `eventId` para repetir. Passe `reducedMotion` para eliminar interpolação.
- Na raiz, rode `node --test apps/web/src/visual/survivors/layout.test.mjs`. Esse teste cobre a distribuição das bases. Verificação visual integrada pelo componente de mesa.
