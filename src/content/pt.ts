import { STAGE_PR, compressorStages } from '../physics';
import type { Block, EngineId, InputKey, LensId, Messages } from './types';

/**
 * Portuguese (Brazil) text for the content. Same ids as the English data; `localize.ts` swaps it in.
 * Terms follow Brazilian engineering courses: empuxo, câmara de combustão, bocal, estação.
 * Integrity tests check that every English text has a translation with the same terms and formulas.
 */
export interface EngineText {
  name: string;
  lenses: Record<LensId, string>;
  controls: Partial<Record<InputKey, string>>;
  parts: Record<string, { name: string; short: string; text: string }>;
  items: Record<LensId, Record<string, { chip?: string; title?: string; body?: string; real?: string }>>;
}

export interface ContentText {
  engines: Record<EngineId, EngineText>;
  glossary: Record<string, { name: string; def: string }>;
  theory: Record<string, { title: string; body: Block[]; see?: string[] }>;
  messages: Messages;
  /** per source: the citation (only where it changes) and the topic labels, in order */
  sources: { what: string[] }[];
}

const LENSES: Record<LensId, string> = { anatomy: 'Anatomia', cycle: 'Ciclo', perf: 'Desempenho' };
const M0 = 'Mach de voo [[M0]]';
const H = '[[h:Altitude]]';
const MDOT = '[[mdot:Vazão de ar ṁ0]]';
/** the component figures of the real cycle (each engine lists the ones it has) */
const FIG = {
  pid: '[[pid:Entrada πd]]', ef: '[[ef:Fan ef]]', ec: '[[ec:Compressor ec]]', pib: '[[pib:Combustor πb]]', etab: '[[etab:Combustor ηb]]',
  et: '[[et:Turbina et]]', etL: '[[etL:Turbina de potência etL]]', etam: '[[etam:Eixo ηm]]', etg: '[[etg:Caixa de redução ηg]]', piM: '[[piM:Misturador πM]]', M6: '[[M6:Mach do misturador M6]]',
  piAB: '[[piAB:Pós-combustor πAB]]', etaAB: '[[etaAB:Pós-combustor ηAB]]', pin: '[[pin:Bocal πn]]', pifn: '[[pifn:Bocal do fan πfn]]',
};
const figs = (...k: (keyof typeof FIG)[]) => Object.fromEntries(k.map((x) => [x, FIG[x]]));

export const PT: ContentText = {
  engines: {
    ramjet: {
      name: 'Ramjet',
      lenses: LENSES,
      controls: { M0, Tt4: '[[Tt4]], saída da câmara', h: H, mdot: MDOT, ...figs('pid', 'pib', 'etab', 'pin') },
      parts: {
        inlet: { name: 'Entrada de ar', short: 'Entrada', text: 'Desacelera o ar da velocidade de voo até uma velocidade subsônica baixa, e é essa desaceleração que o comprime. Em voo supersônico, as ondas de choque do [[spike:cone de entrada]] fazem a maior parte do trabalho.' },
        burner: { name: 'Câmara de combustão', short: 'Câmara', text: 'As [[fuelinjector:barras de injeção]] lançam combustível no ar lento. Atrás dos [[flameholder:estabilizadores de chama]], uma esteira de gás recirculando mantém a chama acesa.' },
        nozzle: { name: 'Bocal', short: 'Bocal', text: 'O [[cdnozzle:bocal convergente–divergente]] acelera o gás quente além da velocidade do som, até [[V9]].' },
        casing: { name: 'Carcaça', short: 'Carcaça', text: 'Suporta a pressão da combustão e carrega o [[manifold:anel de combustível]], o [[igniter:ignitor]] e os [[mount:pontos de fixação]]. Uma unidade de controle de combustível embaixo dosa o combustível por uma [[fueltube:linha de combustível]]; [[harness:cabos]] vão até o ignitor e as sondas de pressão e temperatura.' },
      },
      items: {
        anatomy: {
          overview: { chip: 'Visão geral', title: 'Ramjet', body: 'O motor a jato mais simples, sem partes móveis. Só a velocidade de voo comprime o ar, então ele só funciona quando já está voando rápido.' },
          exploded: { chip: 'Explodido', title: 'Vista explodida' },
        },
        cycle: {
          thrust: { title: 'Empuxo', body: 'Um motor empurra jogando ar para trás. Ele admite ar na velocidade de voo [[V0]] e o expele mais rápido, a [[V9]]. Por quilograma de ar por segundo, o empuxo é o ganho de velocidade: $$\\frac{F}{\\dot m_0} = V_9 - V_0$$', real: 'No ciclo real a massa do próprio combustível sai com o jato, 1 + [[f]] quilogramas por quilograma de ar: $$\\frac{F}{\\dot m_0} = (1+f)\\,V_9 - V_0$$' },
          stations: { title: 'Estações', body: 'Os pontos ao longo de um motor são numerados por uma convenção comum: as [[stations:estações]]. Um ramjet usa quatro delas: 0, 2, 4 e 9.' },
          total: { chip: 'Compressão de aríete', title: 'Temperatura total', body: 'Desacelerar o ar o aquece: energia cinética vira energia interna. A temperatura que o ar atinge quando levado ao repouso é a [[Tt:temperatura total]]: $$T_t = T\\left(1+\\frac{\\gamma-1}{2}M^2\\right) = \\tau_r\\,T_0$$', real: 'No ciclo real a entrada de ar mantém só [[pid:πd]] da pressão total; acima de Mach 1 os choques levam mais. A temperatura total não muda: não há trabalho, só perda de pressão.' },
          heat: { title: 'Adição de calor', body: 'A queima do combustível eleva a temperatura total de Tt2 a Tt4, a pressão quase constante. O combustível necessário por quilograma de ar é $$f = \\frac{c_p\\,(T_{t4}-T_{t2})}{h_{PR}}$$', real: 'No ciclo real o combustor libera [[etab:ηb]] da energia do combustível, o gás quente tem seu próprio $c_{pt}$, e o combustível aquece também a própria massa: $$f = \\frac{\\tau_\\lambda - \\tau_r}{\\eta_b\\,h_{PR}/(c_{pc}\\,T_0) - \\tau_\\lambda}$$ com $\\tau_\\lambda = c_{pt}T_{t4}/(c_{pc}T_0)$. O combustor também perde um pouco de pressão: [[pib:πb]].' },
          expansion: { title: 'Expansão', body: 'O bocal transforma o gás quente e pressurizado de volta em velocidade. Como Tt4 é maior que Tt2, o gás sai mais rápido do que entrou: $$\\frac{V_9}{V_0} = \\sqrt{\\frac{T_{t4}}{T_{t2}}}$$', real: 'No ciclo real o bocal parte de menos pressão total, depois de [[pid:πd]], [[pib:πb]] e do seu próprio [[pin:πn]], e expande um gás com $\\gamma_t$: $$\\frac{V_9^2}{2} = c_{pt}\\,T_{t9}\\left[1-\\left(\\frac{P_{t9}}{P_9}\\right)^{-(\\gamma_t-1)/\\gamma_t}\\right]$$' },
          brayton: { title: 'Ciclo Brayton', body: 'Comprimir, aquecer a pressão constante, expandir: o [[brayton:ciclo Brayton]]. Sua [[etaT:eficiência térmica]] depende só de quanto o ar foi comprimido: $$\\eta_T = 1 - \\frac{1}{\\tau_r}$$', real: 'No ciclo real as perdas deixam [[etaT:ηT]] abaixo disso. Ela é medida pelo jato, como a energia cinética ganha sobre a energia do combustível: $$\\eta_T = \\frac{(1+f)\\,V_9^2 - V_0^2}{2\\,f\\,h_{PR}}$$' },
        },
        perf: {
          mach: { title: 'Mach de voo', body: 'Lento demais, e há pouca compressão. Rápido demais, e o ar chega tão quente que cabe pouco combustível antes de Tt4. O empuxo específico tem um pico no meio, no ciclo ideal em $$\\tau_r = \\tau_\\lambda^{1/3}$$ Em baixa velocidade, um ramjet quase não gera empuxo: um foguete auxiliar ou um turbojato precisa colocá-lo em movimento.' },
          efficiency: { title: 'Eficiência', body: 'A eficiência térmica sobe sempre com M0, já que toda a compressão vem da velocidade. A [[etaP:eficiência propulsiva]] sobe à medida que V9 se aproxima de V0.' },
          tt4: { title: 'Temperatura da câmara', body: 'Um [[Tt4]] mais alto coloca mais energia em cada quilograma de ar: mais empuxo específico, ou seja, um motor menor para o mesmo empuxo. O limite é o que as paredes e o bocal suportam.' },
        },
      },
    },
    turbojet: {
      name: 'Turbojato',
      lenses: LENSES,
      controls: { M0, pic: '[[pic:Razão de pressão πc]]', Tt4: '[[Tt4]], entrada da turbina', ab: '[[afterburner:Pós-combustor]]', Tt7: '[[Tt7]], saída do pós-combustor', h: H, mdot: MDOT, ...figs('pid', 'ec', 'pib', 'etab', 'et', 'etam', 'piAB', 'etaAB', 'pin') },
      parts: {
        inlet: { name: 'Entrada de ar', short: 'Entrada', text: 'Desacelera o ar e o entrega uniforme ao compressor. As [[igv:palhetas-guia de entrada]] ajustam o ângulo do ar antes do primeiro estágio.' },
        comp: { name: 'Compressor', short: 'Compressor', text: 'Cada estágio tem um [[rotor]], que gira e adiciona energia ao ar, seguido de um [[stator:estator]], fixo, que transforma essa velocidade em pressão. A [[pic:razão de pressão πc]] define quantos estágios são necessários.' },
        burner: { name: 'Câmara de combustão', short: 'Câmara', text: 'Queima combustível a pressão quase constante. Os [[swirler:turbilhonadores]] seguram a chama; os [[dilution:furos de diluição]] resfriam o gás antes da turbina.' },
        turb: { name: 'Turbina', short: 'Turbina', text: 'Extrai a potência que aciona o compressor. As [[ngv:palhetas-guia do bocal]] aceleram o gás e o direcionam para o [[turbrotor:rotor]].' },
        ab: { name: 'Pós-combustor', short: 'Pós-comb.', text: 'Uma segunda câmara de combustão depois da turbina. As [[fuelinjector:barras de injeção]] adicionam combustível ao gás, que ainda tem a maior parte do oxigênio, e os [[flameholder:estabilizadores de chama]] mantêm a chama acesa. Um [[abliner:revestimento de resfriamento]] protege o duto.' },
        exhaust: { name: 'Bocal', short: 'Bocal', text: 'Transforma a energia que sobrou no gás em velocidade de jato. O empuxo vem da diferença entre [[V9]] e [[V0]]. Com pós-combustor, um [[varnozzle:bocal variável]] se abre quando ele acende.' },
        shaft: { name: 'Eixo e mancais', short: 'Eixo', text: 'Liga turbina e compressor: mesma rotação, mesma potência. Três [[bearing:mancais]] o sustentam.' },
        casing: { name: 'Carcaça e acessórios', short: 'Carcaça', text: 'Suporta a pressão interna e carrega os estatores, os [[mount:pontos de fixação]] e os acessórios. A [[gearbox:caixa de acessórios]], embaixo, tira potência do eixo para as bombas e o gerador.' },
      },
      items: {
        anatomy: {
          overview: { chip: 'Visão geral', title: 'Turbojato', body: 'Um ramjet com um compressor na frente, acionado por uma turbina atrás. Ele comprime o ar mesmo parado.' },
          shaft: { chip: 'Eixo' },
          casing: { chip: 'Carcaça' },
          accessories: { chip: 'Acessórios', title: 'Acessórios', body: 'Um eixo de torre leva potência do compressor para a [[gearbox:caixa de acessórios]] embaixo, que gira as bombas de combustível e de óleo, o [[generator:gerador]] e, na partida, o [[starter:motor de partida]]. O [[oiltank:tanque de óleo]] alimenta os mancais, [[fueltube:linhas de combustível]] vão até o [[manifold:anel de combustível]], um [[bleed:duto de sangria]] leva ar quente para a frente para manter a entrada de ar sem gelo, e [[harness:chicotes elétricos]] ligam os [[igniter:ignitores]] e as [[egt:sondas de EGT]].' },
          exploded: { chip: 'Explodido', title: 'Vista explodida' },
        },
        cycle: {
          matching: { title: 'Casamento', body: 'As áreas de um motor construído são fixas. O gás está bloqueado na entrada da turbina e, na maioria dos voos, no bocal, então a turbina mantém sua razão de projeto $\\tau_t$. O balanço do eixo então prende o compressor a um só número, $T_{t4}/T_{t2}$. Com R para o ponto de projeto: $$\\tau_c - 1 = (\\tau_c-1)_R\\,\\frac{T_{t4}/T_{t2}}{(T_{t4}/T_{t2})_R}$$ Mais acelerador, ou ar mais frio na entrada, dá mais [[pic:πc]].' },
          compression: { title: 'Compressão', body: 'A velocidade comprime o ar na entrada ([[tau_r:τr]]), e então o compressor multiplica a pressão por [[pic:πc]]. Num compressor ideal, a temperatura acompanha a pressão: $$\\tau_c = \\frac{T_{t3}}{T_{t2}} = \\pi_c^{(\\gamma-1)/\\gamma}$$', real: 'No ciclo real a entrada de ar mantém [[pid:πd]] da pressão total, e o compressor aquece mais o ar para a mesma razão de pressão, pela sua [[ec:eficiência politrópica ec]]: $$\\tau_c = \\pi_c^{(\\gamma_c-1)/(\\gamma_c\\,e_c)}$$' },
          combustion: { title: 'Combustão', body: 'O combustível eleva a temperatura total até Tt4 a pressão quase constante: $$f = \\frac{c_p\\,(T_{t4}-T_{t3})}{h_{PR}}$$', real: 'No ciclo real o combustor libera [[etab:ηb]] da energia do combustível e mantém [[pib:πb]] da pressão; o gás quente tem seu próprio $c_{pt}$, e o combustível aquece também a própria massa: $$f = \\frac{\\tau_\\lambda - \\tau_r\\,\\tau_c}{\\eta_b\\,h_{PR}/(c_{pc}\\,T_0) - \\tau_\\lambda}$$ com $\\tau_\\lambda = c_{pt}T_{t4}/(c_{pc}T_0)$.' },
          turbine: { title: 'Turbina', body: 'A turbina tira do gás exatamente o trabalho de que o compressor precisa. A queda de temperatura nela é igual à subida no compressor: $$T_{t4}-T_{t5} = T_{t3}-T_{t2}$$', real: 'No ciclo real, 1 + f quilogramas de gás acionam o compressor por um eixo que passa [[etam:ηm]] do trabalho: $$\\eta_m\\,(1+f)\\,\\tau_\\lambda\\,(1-\\tau_t) = \\tau_r\\,(\\tau_c-1)$$ Com [[et:et]] abaixo de 1, o mesmo trabalho pede uma queda de pressão maior: $$\\pi_t = \\tau_t^{\\gamma_t/((\\gamma_t-1)\\,e_t)}$$' },
          reheat: { title: 'Pós-combustão', body: 'Depois da turbina, o gás ainda carrega a maior parte do oxigênio. O [[afterburner:pós-combustor]] queima mais combustível nele a pressão constante, de Tt5 até [[Tt7]], e o bocal o expande a partir daí. Combustível do motor inteiro: $$f = \\frac{c_p\\,T_0\\,(\\tau_{\\lambda AB}-\\tau_r)}{h_{PR}}$$', real: 'No ciclo real o pós-combustor libera [[etaAB:ηAB]] da energia do seu combustível e mantém [[piAB:πAB]] da pressão. Seu balanço de energia, por quilograma de ar: $$f_{AB} = \\frac{(1+f)\\,(c_{pAB}\\,T_{t7} - c_{pt}\\,T_{t5})}{\\eta_{AB}\\,h_{PR} - c_{pAB}\\,T_{t7}}$$' },
          nozzle: { title: 'Bocal', body: 'O que a turbina deixa no gás vira velocidade de jato. Quanto mais quente o gás que entra no bocal, mais rápido o jato.', real: 'No ciclo real o bocal mantém [[pin:πn]] da pressão total que resta depois de todas as perdas antes dele, e expande o gás com as suas próprias propriedades ($\\gamma_{AB}$ e $c_{pAB}$ com o pós-combustor aceso): $$\\frac{V_9^2}{2} = c_{pt}\\,T_{t9}\\left[1-\\left(\\frac{P_{t9}}{P_9}\\right)^{-(\\gamma_t-1)/\\gamma_t}\\right]$$ A massa de combustível sai com o jato, inclusive a do pós-combustor: $$\\frac{F}{\\dot m_0} = (1+f)\\,V_9 - V_0$$' },
          brayton: { title: 'Ciclo Brayton', body: 'O mesmo [[brayton:ciclo Brayton]] do ramjet, com o compressor somando uma segunda compressão. Mais compressão, maior [[etaT:eficiência térmica]]: $$\\eta_T = 1-\\frac{1}{\\tau_r\\,\\tau_c}$$', real: 'No ciclo real as perdas deixam [[etaT:ηT]] abaixo disso. Ela é medida pelo jato, como a energia cinética ganha sobre a energia do combustível: $$\\eta_T = \\frac{(1+f)\\,V_9^2 - V_0^2}{2\\,f\\,h_{PR}}$$' },
        },
        perf: {
          flight: { title: 'Velocidade e altitude', body: 'O empuxo segue o ar que o motor admite. Mais alto, o ar é mais rarefeito, então cada curva fica mais baixa. Ao longo de uma curva, a velocidade empurra mais ar para a entrada, mas também o aquece. Enquanto esse ar está frio, o compressor fica no limite de [[pic:πc]] e segura o acelerador; quando aquece o bastante, todo o [[Tt4]] está em uso e é πc que cai.' },
          throttle: { title: 'Acelerador', body: 'Reduzir o acelerador baixa [[Tt4]]: πc, vazão de ar e empuxo caem juntos. O jato mais lento desperdiça menos, então a [[etaP:eficiência propulsiva]] sobe, enquanto a compressão mais fraca reduz a [[etaT:eficiência térmica]]. O combustível por newton cai um pouco no início e depois sobe muito: é o gancho do acelerador. Um pós-combustor acrescenta um segundo ramo, com mais empuxo a um custo bem maior.' },
          line: { title: 'Linha de operação', body: 'Acelerador, velocidade e altitude movem o compressor por quase a mesma linha, definida pelas áreas da entrada da turbina e do bocal: mais [[mc2:vazão corrigida]], mais [[pic:πc]]. A curva cheia move o acelerador e a tracejada, o Mach de voo. A marca cinza é o ponto de projeto.' },
          pic: { title: 'Razão de pressão', body: 'Mais compressão aumenta a eficiência, mas também aquece o ar antes da câmara, deixando menos espaço para combustível até Tt4. No ciclo ideal, o empuxo específico tem pico em $$\\tau_c = \\frac{\\sqrt{\\tau_\\lambda}}{\\tau_r}$$' },
          efficiency: { title: 'Eficiência', body: 'A eficiência térmica sobe sempre com [[pic:πc]]. Depois do pico de empuxo, o jato desacelera em direção à velocidade de voo, então a [[etaP:eficiência propulsiva]] também sobe: menos empuxo por quilograma de ar, menos combustível por newton.' },
          tt4: { title: 'Temperatura da turbina', body: 'Um [[Tt4]] mais alto coloca mais energia em cada quilograma de ar: mais empuxo específico, ou seja, um motor menor para o mesmo empuxo. O limite é o que as palhetas da turbina suportam.' },
          tt7: { title: 'Temperatura do pós-combustor', body: 'Um [[Tt7]] mais alto acelera o jato, então o empuxo cresce. O calor entra na menor pressão do motor, então uma parte menor dele vira energia do jato: a [[etaT:eficiência térmica]] cai e o combustível por newton sobe.' },
          abcost: { title: 'Empuxo por combustível', body: 'O pós-combustor troca combustível por empuxo: queima muito mais combustível por quilograma de ar para ganhar empuxo específico, então cada newton custa mais combustível. Caças o acendem na decolagem, na subida e na arrancada supersônica, não em cruzeiro. Ligado, o empuxo tem pico num [[pic:πc]] bem mais alto.' },
          mach: { title: 'Mach de voo', body: 'À medida que M0 sobe, a entrada de ar faz mais da compressão e o compressor menos. Perto de Mach 3 o turbojato perde espaço, e o ramjet assume.' },
        },
      },
    },
    turbofan: {
      name: 'Turbofan',
      lenses: LENSES,
      controls: { M0, pic: '[[pic:Razão de pressão global πc]]', pif: '[[pif:Razão de pressão do fan πf]]', alpha: '[[alpha:Razão de bypass α]]', Tt4: '[[Tt4]], entrada da turbina', mix: '[[mixer:Misturador]]', ab: '[[afterburner:Pós-combustor]]', Tt7: '[[Tt7]], saída do pós-combustor', h: H, mdot: MDOT, ...figs('pid', 'ef', 'ec', 'pib', 'etab', 'et', 'etam', 'piM', 'M6', 'piAB', 'etaAB', 'pin', 'pifn') },
      parts: {
        fan: { name: 'Fan', short: 'Fan', text: 'Uma única fileira de [[fanblade:pás do fan]] largas atrás do [[spinner:spinner]]. Ele comprime todo o ar um pouco; o [[splitter:divisor de fluxo]] então manda a maior parte em volta do núcleo.' },
        comp: { name: 'Compressor', short: 'Compressor', text: 'Só o ar do núcleo passa por ele. Cada estágio junta um [[rotor]] e um [[stator:estator]], como no turbojato, até a [[pic:razão de pressão global πc]].' },
        burner: { name: 'Câmara de combustão', short: 'Câmara', text: 'Queima combustível no ar do núcleo a pressão quase constante. Os [[swirler:turbilhonadores]] seguram a chama; os [[dilution:furos de diluição]] resfriam o gás antes da turbina.' },
        turb: { name: 'Turbina', short: 'Turbina', text: 'Os estágios de alta pressão ([[ngv:palhetas-guia]] e [[turbrotor:rotor]]) acionam o compressor; a [[lpt:turbina de baixa pressão]] atrás deles aciona o fan.' },
        mixer: { name: 'Misturador', short: 'Misturador', text: 'Lóbulos que dobram o gás quente do núcleo e o ar frio de bypass um dentro do outro, para saírem como um só jato. Eles só se encontram na mesma pressão, o que fixa a [[alpha:razão de bypass]]. Como a mistura acontece atrás da turbina, o duto de bypass envolve o núcleo inteiro: o motor fica mais longo e pesado por fora, por isso a maioria dos aviões de linha usa escapamentos separados.' },
        ab: { name: 'Pós-combustor', short: 'Pós-comb.', text: 'Queima combustível na corrente misturada, que ainda tem a maior parte do oxigênio: [[fuelinjector:barras de injeção]], [[flameholder:estabilizadores de chama]] e um [[abliner:revestimento de resfriamento]], como no turbojato.' },
        exhaust: { name: 'Bocal', short: 'Bocal', text: 'Transforma o que sobrou no gás no jato, em volta de um [[cone:cone de cauda]]. Com escapamentos separados, leva só o gás do núcleo; depois de um misturador, as duas correntes. Com pós-combustor, é um [[varnozzle:bocal variável]].' },
        casing: { name: 'Carcaça do fan, duto de bypass e acessórios', short: 'Carcaça fan', text: 'A carcaça do fan segura o fan e forma a parede externa do duto de bypass. Atrás do fan, as [[ogv:palhetas-guia de saída]] endireitam o ar de bypass, a parede do [[splitter:divisor de fluxo]] forma o lado interno, e o [[fannozzle:bocal do fan]] no fim forma o jato de bypass. O núcleo tem as próprias carcaças. Os acessórios ficam pendurados por fora.' },
        shaft: { name: 'Eixos', short: 'Eixos', text: 'Dois eixos, um dentro do outro: o interno liga o fan à turbina de baixa pressão, o externo liga o compressor à turbina de alta pressão. Cada um gira na sua própria rotação. [[bearing:Mancais]] sustentam os dois.' },
      },
      items: {
        anatomy: {
          overview: { chip: 'Visão geral', title: 'Turbofan', body: 'Um núcleo de turbojato que também aciona um fan. Parte do ar passa em volta do núcleo, e a [[alpha:razão de bypass]] diz quanto: os aviões de linha modernos mandam de cinco a doze vezes o ar do núcleo em volta dele, para um jato grande, lento e eficiente; caças, menos de uma vez, para um jato pequeno e rápido.' },
          casing: { chip: 'Duto de bypass' },
          accessories: { chip: 'Acessórios', title: 'Acessórios', body: 'O motor alimenta os próprios sistemas. Um eixo radial leva potência do núcleo para a [[gearbox:caixa de acessórios]] na carcaça do fan, que gira as bombas de combustível e de óleo, o [[generator:gerador]] e, na partida, o [[starter:motor de partida]]. O [[fadec:FADEC]] comanda o combustível; o [[oiltank:tanque de óleo]] alimenta os mancais; os [[bleed:dutos de sangria]] levam ar comprimido para a aeronave; os [[harness:chicotes elétricos]] levam os sinais; as [[fueltube:linhas de combustível]] alimentam o [[manifold:anel de combustível]]; e os [[acc:anéis de controle de folga]] resfriam a carcaça da turbina para as pontas das pás passarem rentes a ela.' },
          shaft: { chip: 'Eixos' },
          exploded: { chip: 'Explodido', title: 'Vista explodida' },
        },
        cycle: {
          compression: { title: 'Compressão', body: 'O fan comprime todo o ar por [[pif:πf]]. O ar do núcleo segue pelo compressor, até [[pic:πc]] no total: $$\\tau_f = \\pi_f^{(\\gamma-1)/\\gamma} \\qquad \\tau_c = \\pi_c^{(\\gamma-1)/\\gamma}$$', real: 'No ciclo real a entrada de ar mantém [[pid:πd]] da pressão total, e o fan e o compressor aquecem mais o ar para as mesmas razões de pressão, pelas suas eficiências politrópicas [[ef:ef]] e [[ec:ec]]: $$\\tau_f = \\pi_f^{(\\gamma_c-1)/(\\gamma_c\\,e_f)} \\qquad \\tau_c = \\pi_c^{(\\gamma_c-1)/(\\gamma_c\\,e_c)}$$' },
          combustion: { title: 'Combustão', body: 'Só o ar do núcleo queima combustível, então [[f]] conta quilogramas de combustível por quilograma de ar do núcleo: $$f = \\frac{c_p\\,(T_{t4}-T_{t3})}{h_{PR}}$$', real: 'No ciclo real o combustor libera [[etab:ηb]] da energia do combustível e mantém [[pib:πb]] da pressão; o gás quente tem seu próprio $c_{pt}$, e o combustível aquece também a própria massa. Por quilograma de ar do núcleo: $$f = \\frac{\\tau_\\lambda - \\tau_r\\,\\tau_c}{\\eta_b\\,h_{PR}/(c_{pc}\\,T_0) - \\tau_\\lambda}$$ com $\\tau_\\lambda = c_{pt}T_{t4}/(c_{pc}T_0)$.' },
          turbine: { title: 'Turbina', body: 'A turbina paga o compressor e o fan, que move [[alpha:α]] vezes mais ar: $$T_{t4}-T_{t5} = (T_{t3}-T_{t2}) + \\alpha\\,(T_{t13}-T_{t2})$$', real: 'No ciclo real, 1 + f quilogramas de gás acionam o compressor e o fan por um eixo que passa [[etam:ηm]] do trabalho: $$\\tau_t = 1-\\frac{\\tau_r\\left[\\tau_c-1 + \\alpha\\,(\\tau_f-1)\\right]}{\\eta_m\\,(1+f)\\,\\tau_\\lambda}$$ Com [[et:et]] abaixo de 1, o mesmo trabalho pede uma queda de pressão maior: $$\\pi_t = \\tau_t^{\\gamma_t/((\\gamma_t-1)\\,e_t)}$$' },
          jets: { title: 'Dois jatos', body: 'O gás do núcleo sai quente e rápido a [[V9]]; o ar de bypass sai frio e mais lento a [[V19]]. O empuxo soma os dois, por quilograma de todo o ar: $$\\frac{F}{\\dot m_0} = \\frac{a_0}{1+\\alpha}\\left[\\left(\\frac{V_9}{a_0}-M_0\\right) + \\alpha\\left(\\frac{V_{19}}{a_0}-M_0\\right)\\right]$$', real: 'No ciclo real o bocal do núcleo mantém [[pin:πn]] e o bocal do fan [[pifn:πfn]] da pressão total, e o jato do núcleo leva a massa do combustível: $$\\frac{F}{\\dot m_0} = \\frac{(1+f)\\,V_9 - V_0 + \\alpha\\,(V_{19}-V_0)}{1+\\alpha}$$' },
          mixing: { title: 'Mistura', body: 'O gás quente do núcleo e o ar frio de bypass se encontram na mesma pressão total. A turbina precisa baixar o núcleo até a pressão do fan, $$\\pi_t = \\frac{\\pi_f}{\\pi_c}$$ e o balanço de trabalho dela fixa então a [[alpha:razão de bypass]]. A corrente misturada fica com a temperatura média, ponderada pela massa: $$T_{t6} = \\frac{T_{t5} + \\alpha\\,T_{t13}}{1+\\alpha}$$', real: 'No ciclo real o misturador é um duto de área constante. O gás do núcleo entra nele a Mach [[M6:M6]], e juntar duas correntes de velocidade e temperatura diferentes custa pressão total, além do que as paredes levam, [[piM:πM]]. Quanto mais rápido o núcleo entra, maior a perda; perto de M6 0,7 o escoamento chegaria à velocidade do som.' },
          reheat: { title: 'Pós-combustão', body: 'O [[afterburner:pós-combustor]] aquece toda a corrente misturada, núcleo e bypass, a pressão constante até [[Tt7]]. Combustível do motor inteiro, por quilograma de todo o ar: $$\\frac{f}{1+\\alpha} = \\frac{c_p\\,T_0\\,(\\tau_{\\lambda AB}-\\tau_r)}{h_{PR}}$$', real: 'No ciclo real o pós-combustor libera [[etaAB:ηAB]] da energia do seu combustível e mantém [[piAB:πAB]] da pressão. Ele aquece uma mistura de gás quente e ar do bypass, cujo $c_p$ é a média das duas, ponderada pela massa.' },
          bypass: { title: 'Corrente de bypass', body: 'O ar de bypass é comprimido pelo fan e expandido de volta à pressão ambiente sem receber calor. No [[ts:diagrama T–s]] ele sobe até 13 e desce pela mesma reta: tira trabalho da turbina e o devolve como velocidade de jato.', real: 'No ciclo real o [[ef:ef]] do fan inclina para a direita a subida até 13, e os dutos e bocais perdem parte da pressão, então o ar do bypass sai mais devagar que no ciclo ideal.' },
          efficiency: { title: 'Eficiência', body: 'A eficiência térmica é a do núcleo, como no turbojato: $$\\eta_T = 1-\\frac{1}{\\tau_r\\,\\tau_c}$$ O fan aumenta a [[etaP:eficiência propulsiva]]: a mesma energia empurra mais ar, mais devagar, mais perto da velocidade de voo.', real: 'No ciclo real as perdas deixam [[etaT:ηT]] abaixo disso. Ela é medida pelos dois jatos, como a energia cinética ganha sobre a energia do combustível: $$\\eta_T = \\frac{(1+f)\\,V_9^2 + \\alpha\\,V_{19}^2 - (1+\\alpha)\\,V_0^2}{2\\,f\\,h_{PR}}$$' },
        },
        perf: {
          alpha: { title: 'Razão de bypass', body: 'Mais ar de bypass espalha a energia do núcleo por mais massa: o empuxo específico cai, e o combustível por newton também, até um mínimo. No ciclo ideal, ele fica onde o jato do núcleo é a média entre o jato do fan e o voo: $$V_9 = \\frac{V_{19}+V_0}{2}$$' },
          pifmix: { title: 'Razão de pressão do fan, misturado', body: 'Com um misturador, [[pif:πf]] fixa a razão de bypass: uma pressão de fan maior deixa menos para a turbina dar, então menos ar pode passar em volta do núcleo. πf baixo dá o bypass alto de um avião de linha; πf alto, o bypass baixo de um caça e um jato mais rápido.' },
          tt7: { title: 'Temperatura do pós-combustor', body: 'Um [[Tt7]] mais alto acelera o jato único. Com todo o ar passando pela chama, o ganho é grande, e o combustível por newton também.' },
          abcost: { title: 'Empuxo por combustível', body: 'Acender o pós-combustor num turbofan misturado multiplica o empuxo do mesmo motor, com um consumo muito maior: para decolagem, subida e arrancada supersônica, como nos caças.' },
          pif: { title: 'Razão de pressão do fan', body: 'Para uma razão de bypass dada, o empuxo tem pico, e o combustível por newton tem mínimo, no ciclo ideal quando os dois jatos saem com a mesma velocidade, [[V9]] = [[V19]]. O combustível por quilograma de ar do núcleo não depende do fan.' },
          pic: { title: 'Razão de pressão', body: 'Como no turbojato, mais compressão aumenta a eficiência térmica e reduz o combustível por newton, até o ar sair do compressor quente demais para receber muito combustível.' },
          mach: { title: 'Mach de voo', body: 'Um turbofan perde empuxo depressa quando a velocidade de voo sobe: o jato lento de bypass tem pouca folga sobre [[V0]]. Por isso aviões de linha cruzam perto de Mach 0,8, e caças usam razões de bypass pequenas.' },
        },
      },
    },
    turboprop: {
      name: 'Turboélice',
      lenses: LENSES,
      controls: { M0, pic: '[[pic:Razão de pressão πc]]', Tt4: '[[Tt4]], entrada da turbina', tt: '[[tt:Expansão na turbina τt]]', etaProp: '[[etaProp:Eficiência da hélice ηprop]]', h: H, mdot: '[[mdot:Vazão de ar do núcleo ṁ0]]', ...figs('pid', 'ec', 'pib', 'etab', 'et', 'etL', 'etam', 'etg', 'pin') },
      parts: {
        prop: { name: 'Hélice', short: 'Hélice', text: 'Seis [[propblade:pás da hélice]] num cubo, como no ATR 72; o Dash 8-100 usa quatro. Elas movem uma massa de ar muito grande um pouco: a maior parte do empuxo, com alta [[etaP:eficiência propulsiva]], desde que o voo seja lento.' },
        rgb: { name: 'Caixa de redução', short: 'Redução', text: 'A turbina de potência gira rápido demais para a hélice. A [[rgb:caixa de redução]] no nariz reduz a rotação do eixo de 13 a 23 vezes, conforme o motor (15 no PT6A), e multiplica o torque.' },
        inlet: { name: 'Entrada de ar', short: 'Entrada', text: 'Uma tomada anular atrás da caixa de redução. Só o ar do núcleo entra no motor; a hélice move o resto por fora.' },
        comp: { name: 'Compressor', short: 'Compressor', text: 'Estágios axiais de [[rotor]] e [[stator:estator]] aumentam a pressão por [[pic:πc]], como no turbojato.' },
        burner: { name: 'Câmara de combustão', short: 'Câmara', text: 'Queima combustível a pressão quase constante. Os [[swirler:turbilhonadores]] seguram a chama; os [[dilution:furos de diluição]] resfriam o gás antes da turbina.' },
        turb: { name: 'Turbinas', short: 'Turbinas', text: 'A turbina do gerador de gás ([[ngv:palhetas-guia]] e [[turbrotor:rotor]]) aciona o compressor. Atrás dela, a [[powerturbine:turbina de potência]] livre tira a maior parte do que sobra e aciona a hélice pelo próprio eixo.' },
        exhaust: { name: 'Escapamento', short: 'Escape', text: 'Um bocal curto. Sobra pouca energia depois da turbina de potência, então o jato é lento e acrescenta pouco empuxo.' },
        shaft: { name: 'Eixos', short: 'Eixos', text: 'Dois eixos: o do gerador de gás liga o compressor e a turbina dele; o eixo de potência liga a turbina de potência à caixa de redução. [[bearing:Mancais]] sustentam os dois.' },
        casing: { name: 'Carcaça e acessórios', short: 'Carcaça', text: 'Suporta a pressão e carrega a [[gearbox:caixa de acessórios]], o [[manifold:anel de combustível]], os [[igniter:ignitores]] e os [[mount:pontos de fixação]].' },
      },
      items: {
        anatomy: {
          overview: { chip: 'Visão geral', title: 'Turboélice', body: 'Uma turbina a gás que gira uma hélice. As turbinas tiram quase toda a energia do gás como potência no eixo; a hélice a transforma em empuxo movendo muito ar devagar. Eficiente em voos regionais, abaixo de cerca de Mach 0,7.' },
          rgb: { chip: 'Redução' },
          shaft: { chip: 'Eixos' },
          casing: { chip: 'Carcaça' },
          exploded: { chip: 'Explodido', title: 'Vista explodida' },
        },
        cycle: {
          compression: { title: 'Compressão', body: 'A entrada de ar e o compressor aumentam a pressão por [[tau_r:τr]] e [[pic:πc]], exatamente como no turbojato: $$\\tau_c = \\pi_c^{(\\gamma-1)/\\gamma}$$', real: 'No ciclo real a entrada de ar mantém [[pid:πd]] da pressão total, e o compressor aquece mais o ar para a mesma razão de pressão, pela sua [[ec:eficiência politrópica ec]]: $$\\tau_c = \\pi_c^{(\\gamma_c-1)/(\\gamma_c\\,e_c)}$$' },
          combustion: { title: 'Combustão', body: 'O combustível eleva a temperatura total até Tt4: $$f = \\frac{c_p\\,(T_{t4}-T_{t3})}{h_{PR}}$$', real: 'No ciclo real o combustor libera [[etab:ηb]] da energia do combustível e mantém [[pib:πb]] da pressão; o gás quente tem seu próprio $c_{pt}$, e o combustível aquece também a própria massa: $$f = \\frac{\\tau_\\lambda - \\tau_r\\,\\tau_c}{\\eta_b\\,h_{PR}/(c_{pc}\\,T_0) - \\tau_\\lambda}$$ com $\\tau_\\lambda = c_{pt}T_{t4}/(c_{pc}T_0)$.' },
          turbines: { title: 'Duas turbinas', body: 'A turbina do gerador de gás paga o compressor: $$\\tau_{tH} = 1-\\frac{\\tau_r}{\\tau_\\lambda}(\\tau_c-1)$$ A turbina de potência leva o gás até [[tt:τt]] e manda esse trabalho para a hélice. Quanto menor τt, mais potência, e menos sobra para o jato.', real: 'No ciclo real, 1 + f quilogramas de gás acionam o compressor por um eixo que passa [[etam:ηm]] do trabalho: $$\\tau_{tH} = 1-\\frac{1}{\\eta_m\\,(1+f)}\\,\\frac{\\tau_r}{\\tau_\\lambda}\\,(\\tau_c-1)$$ As duas turbinas expandem com [[et:et]] e [[etL:etL]], então o mesmo τt é uma queda de pressão maior.' },
          propeller: { title: 'Hélice', body: 'A hélice transforma potência no eixo em potência de empuxo, com [[etaProp:eficiência ηprop]]. Em coeficientes de trabalho, $$C = \\frac{F\\,V_0}{\\dot m_0\\,c_p\\,T_0}$$ a hélice dá $$C_{prop} = \\eta_{prop}\\,\\tau_\\lambda\\,\\tau_{tH}\\,(1-\\tau_{tL})$$', real: 'No ciclo real a potência chega à hélice pelo eixo e pela [[etg:caixa de redução ηg]], a partir de 1 + f quilogramas de gás: $$C_{prop} = \\eta_{prop}\\,\\eta_g\\,\\eta_m\\,(1+f)\\,\\tau_\\lambda\\,\\tau_{tH}\\,(1-\\tau_{tL})$$' },
          jet: { title: 'Jato do núcleo', body: 'O que a turbina de potência deixa vira um jato lento: $$C_{core} = (\\gamma-1)\\,M_0\\left(\\frac{V_9}{a_0}-M_0\\right)$$ O empuxo soma os dois: $$\\frac{F}{\\dot m_0} = \\frac{(C_{prop}+C_{core})\\,c_p\\,T_0}{V_0}$$', real: 'No ciclo real o jato leva a massa do combustível e sai por um bocal que mantém [[pin:πn]] da pressão: $$C_{core} = (\\gamma_c-1)\\,M_0\\left[(1+f)\\,\\frac{V_9}{a_0}-M_0\\right]$$' },
          efficiency: { title: 'Eficiência', body: 'A eficiência térmica é a do núcleo, $$\\eta_T = 1-\\frac{1}{\\tau_r\\,\\tau_c}$$ e a [[eta0:eficiência global]] compara o trabalho do empuxo com a energia do combustível, $$\\eta_0 = \\frac{F\\,V_0}{f\\,h_{PR}}$$', real: 'No ciclo real a [[etaT:eficiência térmica]] é medida pelo que o motor entrega, a potência de eixo para a hélice mais a energia cinética do jato, sobre a energia do combustível. [[eta0:η0]] mantém a sua definição.' },
        },
        perf: {
          tt: { title: 'Divisão de potência', body: 'Baixar [[tt:τt]] passa energia do jato para a hélice. No ciclo ideal, o empuxo tem pico quando o jato do núcleo sai com a velocidade de voo dividida pela eficiência da hélice: $$V_9 = \\frac{V_0}{\\eta_{prop}}$$' },
          etaProp: { title: 'Eficiência da hélice', body: 'O empuxo cresce quase na mesma proporção que [[etaProp:ηprop]], já que a maior parte vem da hélice. O combustível por quilograma de ar não muda, então o combustível por newton cai à medida que a hélice melhora.' },
          pic: { title: 'Razão de pressão', body: 'Como em toda turbina a gás, mais compressão significa maior eficiência térmica e menos combustível por newton.' },
          mach: { title: 'Mach de voo', body: 'A hélice transforma potência em empuxo, e empuxo é potência dividida por velocidade: quanto mais rápido o voo, menos empuxo com a mesma potência. Perto de Mach 0,7 as pontas das pás se aproximam da velocidade do som e a hélice perde eficiência, o que nenhum dos dois ciclos daqui modela.' },
        },
      },
    },
  },

  glossary: {
    igv: { name: 'Palhetas-guia de entrada', def: 'Palhetas fixas antes do primeiro rotor. Elas dão ao ar o ângulo certo para entrar nas pás.' },
    rotor: { name: 'Rotor', def: 'Uma fileira de pás presas ao eixo, girando. Ela empurra o ar e aumenta sua velocidade e pressão.' },
    stator: { name: 'Estator', def: 'Uma fileira de palhetas presas à carcaça, sem girar. Ela desacelera o ar que sai do rotor, transformando velocidade em pressão, e o alinha para o próximo rotor.' },
    diffuser: { name: 'Difusor', def: 'Um duto que se alarga depois do compressor. Ele desacelera o ar para a chama não se apagar.' },
    liner: { name: 'Tubo de chama', def: 'A parede interna onde acontece a queima. O ar mais frio que passa por fora a mantém inteira.' },
    swirler: { name: 'Turbilhonador', def: 'Palhetas na entrada da câmara que giram o ar. O giro cria uma zona de recirculação onde a chama se mantém acesa mesmo com ar rápido.' },
    dilution: { name: 'Furos de diluição', def: 'Furos no tubo de chama que deixam entrar ar mais frio. Ele se mistura ao gás e o traz para o que a turbina aguenta (Tt4).' },
    fuelnozzle: { name: 'Injetores de combustível', def: 'Pulverizam o combustível dentro da câmara, ao lado dos turbilhonadores.' },
    ngv: { name: 'Palhetas-guia do bocal', def: 'Palhetas fixas antes do rotor da turbina. Elas aceleram o gás e o direcionam para as pás.' },
    turbrotor: { name: 'Rotor da turbina', def: 'Pás num disco preso ao eixo. O gás as empurra e gira o eixo.' },
    bearing: { name: 'Mancal', def: 'Sustenta o eixo girando com pouco atrito.' },
    gearbox: { name: 'Caixa de acessórios', def: 'Engrenagens acionadas pelo eixo do motor. Elas movem a bomba de combustível, a bomba de óleo, o gerador e o motor de partida.' },
    egt: { name: 'Sondas de EGT', def: 'Termopares na saída da turbina. Os pilotos acompanham essa temperatura para não superaquecer o motor.' },
    cone: { name: 'Cone de cauda', def: 'O corpo central que guia o gás suavemente depois da turbina.' },
    nozzle: { name: 'Bocal convergente', def: 'Um duto que se estreita e acelera o gás até a saída.' },
    spike: { name: 'Cone de entrada', def: 'O cone à frente da entrada de ar. Em voo supersônico, suas ondas de choque desaceleram e comprimem o ar antes que ele entre.' },
    fuelinjector: { name: 'Barras de injeção', def: 'Tubos radiais com pequenos furos que borrifam combustível através do escoamento.' },
    flameholder: { name: 'Estabilizador de chama', def: 'Anéis em forma de V atravessando o escoamento. Atrás deles o gás desacelera e recircula, e a chama consegue se manter acesa no ar rápido.' },
    cdnozzle: { name: 'Bocal convergente–divergente', def: 'Ele se estreita até uma garganta, onde o gás atinge Mach 1, e depois se alarga para o gás continuar acelerando além da velocidade do som.' },
    abliner: { name: 'Revestimento do pós-combustor', def: 'Uma camisa perfurada dentro do duto do pós-combustor. O gás mais frio que passa por trás dela protege a carcaça, e os furos amortecem as oscilações de pressão da chama.' },
    varnozzle: { name: 'Bocal variável', def: 'Flapes que ajustam a área do bocal. Eles se abrem quando o pós-combustor acende: o gás mais quente precisa de mais área para passar a mesma vazão de massa, e assim não represa contra a turbina.' },
    spinner: { name: 'Spinner', def: 'O cone no centro do fan. Ele guia o ar suavemente até a raiz das pás.' },
    fanblade: { name: 'Pás do fan', def: 'Pás longas e de corda larga que movem uma grande massa de ar. As pontas giram perto ou acima da velocidade do som.' },
    splitter: { name: 'Divisor de fluxo', def: 'O anel afiado atrás do fan que divide o ar: a parte interna entra no núcleo, o resto desce pelo duto de bypass.' },
    ogv: { name: 'Palhetas-guia de saída', def: 'Palhetas fixas no duto de bypass atrás do fan. Elas tiram o giro que o fan deixa, para o jato de bypass sair reto.' },
    fannozzle: { name: 'Bocal do fan', def: 'O fim do duto de bypass. Ele acelera o ar de bypass no jato do fan.' },
    lpt: { name: 'Turbina de baixa pressão', def: 'Os estágios de turbina atrás da turbina de alta pressão. Giram mais devagar e acionam o fan pelo eixo interno.' },
    starter: { name: 'Motor de partida', def: 'Uma turbina a ar na caixa de acessórios. Na partida, ar comprimido da aeronave a gira, e ela gira o núcleo até o motor funcionar sozinho.' },
    generator: { name: 'Gerador', def: 'Produz a energia elétrica da aeronave, acionado pela caixa de acessórios. Alguns sistemas mantêm a rotação estável com um acionamento de velocidade constante; outros deixam a frequência seguir a rotação do motor.' },
    fadec: { name: 'FADEC', def: 'Controle digital do motor com autoridade total: o computador que dosa o combustível e ajusta as palhetas variáveis a partir da manete do piloto e dos sensores do motor.' },
    oiltank: { name: 'Tanque de óleo', def: 'Guarda o óleo que as bombas mandam para os mancais e a caixa de acessórios, e que volta quente para ser resfriado.' },
    bleed: { name: 'Dutos de sangria', def: 'Tubos que levam ar comprimido do compressor para a aeronave: pressurização da cabine, ar-condicionado, antigelo da asa e da entrada de ar.' },
    harness: { name: 'Chicotes elétricos', def: 'Feixes de fios que ligam os sensores, ignitores e válvulas ao FADEC.' },
    fueltube: { name: 'Linhas de combustível', def: 'Tubos da bomba de combustível na caixa de acessórios até o anel de combustível em volta da câmara.' },
    acc: { name: 'Anéis de controle de folga', def: 'Tubos em volta da carcaça da turbina que sopram sobre ela ar frio, tirado do fan ou do compressor. A carcaça encolhe, então a folga sobre as pontas das pás fica pequena e menos gás escapa por ela.' },
    mixer: { name: 'Misturador', def: 'Lóbulos no fim do núcleo que intercalam o gás quente do núcleo com o ar frio de bypass, para os dois saírem por um só bocal.' },
    propblade: { name: 'Pás da hélice', def: 'Pás longas e torcidas que movem uma grande massa de ar devagar. O passo delas muda, para funcionarem em toda velocidade.' },
    rgb: { name: 'Caixa de redução', def: 'Engrenagens no nariz que baixam a rotação da turbina de potência até o que a hélice pode usar, multiplicando o torque.' },
    powerturbine: { name: 'Turbina de potência', def: 'Uma turbina livre atrás do gerador de gás. Tem eixo próprio e aciona só a hélice.' },
    mount: { name: 'Pontos de fixação', def: 'Onde o motor se prende à aeronave.' },
    igniter: { name: 'Ignitor', def: 'Uma vela na câmara de combustão, usada na partida. Depois disso a chama se mantém sozinha.' },
    manifold: { name: 'Anel de combustível', def: 'Um tubo em forma de anel que alimenta todos os injetores.' },
    pic: { name: 'Razão de pressão do compressor πc', def: `Pressão total na saída do compressor dividida pela da entrada: πc = pt3 / pt2. Cada estágio axial dá cerca de ${String(STAGE_PR).replace('.', ',')}×, então πc = 10 pede cerca de ${compressorStages(10)} estágios.` },
    Tt: { name: 'Temperatura total Tt', def: 'A temperatura que o gás atingiria se fosse levado ao repouso sem perdas. Ela inclui a energia do movimento.' },
    tau_r: { name: 'Razão de temperatura de aríete τr', def: 'Quanto a velocidade de voo sozinha eleva a temperatura total: τr = Tt0 / T0 = 1 + (γ − 1)/2 · M0².' },
    stations: { name: 'Estações', def: 'Pontos numerados ao longo do motor: 0 escoamento livre · 2 entrada do compressor · 3 saída do compressor · 4 entrada da turbina · 5 saída da turbina · 6 saída do misturador · 7 saída do pós-combustor · 9 saída do bocal · 13 saída do fan · 19 saída do bocal do fan.' },
    h: { name: 'Altitude h', def: 'Altura na atmosfera padrão. Ela define a temperatura do escoamento livre T0: cai {{L:6.5}} até {{h:11:0}} e depois fica em {{T:216.65:2}} até {{h:20:0}}.' },
    M0: { name: 'Mach de voo M0', def: 'Velocidade de voo dividida pela velocidade do som no escoamento livre. A {{h:11:0}}, o som viaja a cerca de {{V:295}}.' },
    Tt4: { name: 'Tt4', def: 'Temperatura total na entrada da turbina (a saída da câmara). Limitada pelo que os materiais suportam, é o principal acelerador do ciclo.' },
    pif: { name: 'Razão de pressão do fan πf', def: 'Pressão total atrás do fan dividida pela da frente: πf = pt13 / pt2. Cerca de 1,46 a 1,6 nos fans de acionamento direto dos aviões de linha, 1,3 a 1,4 nos fans com redução.' },
    alpha: { name: 'Razão de bypass α', def: 'Massa de ar pelo duto de bypass por massa de ar pelo núcleo. Os aviões de linha atuais usam cerca de 5 a 12; caças, menos de 1.' },
    V19: { name: 'V19, velocidade do jato do fan', def: 'Velocidade do ar de bypass saindo do bocal do fan. Mais lento que o jato do núcleo, mas em muito maior quantidade.' },
    tt: { name: 'Expansão na turbina τt', def: 'Temperatura total depois das turbinas sobre a de antes delas, τt = Tt5/Tt4. Menor significa mais trabalho tirado do gás.' },
    etaProp: { name: 'Eficiência da hélice ηprop', def: 'Parcela da potência no eixo que vira potência de empuxo, F·V0. Os exemplos de turboélice de Mattingly usam 0,83. Ela cai acima de cerca de Mach 0,7, quando crescem as perdas nas pontas das pás.' },
    eta0: { name: 'Eficiência global η0', def: 'Trabalho do empuxo sobre a energia do combustível: η0 = F·V0/(f·hPR). É o produto das eficiências térmica e propulsiva.' },
    afterburner: { name: 'Pós-combustor', def: 'Uma segunda câmara de combustão entre a turbina e o bocal. Ela queima combustível no oxigênio que a primeira deixou, para mais empuxo a um custo alto de combustível.' },
    Tt7: { name: 'Tt7', def: 'Temperatura total na saída do pós-combustor. Nenhuma turbina vem depois, então ela pode ser mais alta que Tt4.' },
    V0: { name: 'V0, velocidade de voo', def: 'Velocidade do ar que chega ao motor: V0 = M0 · a0.' },
    V9: { name: 'V9, velocidade do jato', def: 'Velocidade do gás que sai do bocal. Quanto mais V9 supera V0, mais empuxo.' },
    f: { name: 'Razão combustível–ar f', def: 'Quilogramas de combustível queimados por quilograma de ar que passa pelo motor.' },
    mdot: { name: 'Vazão de ar ṁ0', def: 'Quilogramas de ar que passam pelo motor a cada segundo: o tamanho dele. O ciclo trabalha por kg de ar; ṁ0 transforma os resultados em empuxo, F = ṁ0·F/ṁ0. O turbofan conta o ar do núcleo e do bypass; o turboélice, só o do núcleo.' },
    mc2: { name: 'Vazão de ar corrigida ṁc2', def: 'A vazão de ar como o compressor a sente: ṁ0·√Tt2/pt2, aqui em porcentagem do valor no ponto de projeto. Com a mesma vazão corrigida e o mesmo πc, o compressor trabalha do mesmo jeito em qualquer altitude.' },
    thrust: { name: 'Empuxo F', def: 'A força que o motor entrega: ṁ0·F/ṁ0, do ciclo em uso. O ciclo ideal subestima o combustível que cada newton custa; o real fica mais perto de um motor com a mesma vazão de ar.' },
    mf: { name: 'Vazão de combustível ṁf', def: 'Combustível queimado por hora: S·F. O mesmo empuxo com S menor queima menos combustível.' },
    F: { name: 'Empuxo específico F/ṁ0', def: 'Empuxo por kg/s de ar que passa pelo motor. Maior significa um motor menor para o mesmo empuxo.' },
    S: { name: 'Consumo específico de combustível S', def: 'Combustível queimado por unidade de empuxo. Menor é melhor.' },
    etaT: { name: 'Eficiência térmica ηT', def: 'Parcela da energia do combustível que vira energia cinética do gás.' },
    etaP: { name: 'Eficiência propulsiva ηP', def: 'Parcela da energia cinética do jato que vira trabalho de empuxo. Ela cai quando V9 é muito maior que V0.' },
    brayton: { name: 'Ciclo Brayton', def: 'Comprimir, aquecer a pressão constante, expandir, rejeitar calor a pressão constante. O ciclo ideal de todo motor a jato.' },
    ts: { name: 'Diagrama T–s', def: 'Temperatura em função da entropia. Compressão e expansão ideais são retas verticais; o aquecimento a pressão constante é uma curva que sobe.' },
    pid: { name: 'Razão de pressão da entrada πd', def: 'Fração da pressão total que a entrada mantém, Pt2/Pt0, em voo subsônico, onde o atrito leva o resto. Acima de Mach 1 as ondas de choque levam mais: a recuperação padrão de choque multiplica esse valor, então uma entrada supersônica perde mais quanto mais rápido voa.' },
    ec: { name: 'Eficiência politrópica do compressor ec', def: 'O quanto cada pequeno passo da compressão se aproxima do ideal. Com ec abaixo de 1 o compressor precisa de mais trabalho, e o ar sai mais quente, para o mesmo πc.' },
    ef: { name: 'Eficiência politrópica do fan ef', def: 'A mesma figura que ec, para o fan.' },
    pib: { name: 'Razão de pressão do combustor πb', def: 'Fração da pressão total que o combustor mantém: aquecer e misturar um gás em movimento custa um pouco de pressão.' },
    etab: { name: 'Eficiência do combustor ηb', def: 'Fração da energia do combustível que chega ao gás; o resto sai sem queimar.' },
    et: { name: 'Eficiência politrópica da turbina et', def: 'O quanto cada pequeno passo da expansão se aproxima do ideal. Com et abaixo de 1 a turbina precisa expandir mais o gás para o mesmo trabalho.' },
    etL: { name: 'Eficiência politrópica da turbina de potência etL', def: 'A mesma figura que et, para a turbina que move a hélice.' },
    etam: { name: 'Eficiência mecânica ηm', def: 'Fração do trabalho da turbina que o eixo repassa, ao compressor ou, num turboélice, à caixa de redução da hélice; os mancais levam o resto.' },
    etg: { name: 'Eficiência da caixa de redução ηg', def: 'Fração do trabalho da turbina de potência que chega à hélice pela caixa de redução.' },
    pin: { name: 'Razão de pressão do bocal πn', def: 'Fração da pressão total que o bocal mantém, pelo atrito nas paredes.' },
    pifn: { name: 'Razão de pressão do bocal do fan πfn', def: 'A mesma figura que πn, para o bocal do bypass.' },
    piM: { name: 'Razão de pressão do misturador πM', def: 'Fração da pressão total que as paredes do misturador mantêm contra o atrito. Misturar o núcleo quente com o ar frio do bypass custa mais pressão total além disso, conforme [[M6]].' },
    M6: { name: 'Mach de entrada do misturador M6', def: 'Número de Mach do gás do núcleo ao entrar no misturador, que define o tamanho dele. Um M6 baixo dá dutos grandes e pouca perda na mistura, mas um motor mais longo e pesado; um M6 alto dá um misturador compacto que perde mais pressão total, e perto de 0,7 o escoamento misturado chega à velocidade do som. Valores típicos vão de 0,3 a 0,5.' },
    piAB: { name: 'Razão de pressão do pós-combustor πAB', def: 'Fração da pressão total que o pós-combustor mantém.' },
    etaAB: { name: 'Eficiência do pós-combustor ηAB', def: 'Fração da energia do combustível do pós-combustor que chega ao gás.' },
  },

  theory: {
    thrust: { title: 'Empuxo', body: [
      'Um motor a jato empurra a aeronave jogando ar para trás. O ar entra na velocidade de voo [[V0]] e sai na velocidade do jato [[V9]]. A força é a quantidade de movimento que o ar ganha a cada segundo: $$F = \\dot m_0\\,(V_9 - V_0)$$',
      'Essa forma supõe que o bocal expande o gás até a pressão externa e que o combustível acrescenta massa desprezível. Dividida pela vazão de ar, ela dá o número pelo qual se comparam motores, o [[F:empuxo específico]]: $$\\frac{F}{\\dot m_0} = V_9 - V_0$$',
      'O ciclo define o empuxo por quilograma por segundo. A vazão de ar $\\dot m_0$ define o tamanho do motor e, com ele, o empuxo absoluto.',
    ], see: ['Empuxo no ramjet'] },
    stations: { title: 'Estações', body: [
      'Os pontos ao longo de um motor são numerados por uma convenção comum (o padrão da indústria é a SAE AS755), então um símbolo indica o mesmo lugar em todo motor. Um índice t marca uma grandeza total: $T_{t4}$ é a temperatura total na estação 4.',
      { head: ['Estação', 'Onde'], table: [['0', 'Escoamento livre, à frente do motor'], ['2', 'Saída da entrada de ar, entrada do compressor'], ['3', 'Saída do compressor, entrada da câmara'], ['4', 'Saída da câmara, entrada da turbina'], ['5', 'Saída da turbina'], ['6', 'Saída do misturador (turbofan misturado; 6A em Mattingly)'], ['7', 'Saída do pós-combustor'], ['9', 'Saída do bocal'], ['13', 'Saída do fan, corrente de bypass'], ['19', 'Saída do bocal do fan']] },
      'Um ramjet não tem compressor nem turbina, então pula 3 e 5. As estações 6, 7, 13 e 19 só aparecem em motores com misturador, pós-combustor ou fan.',
    ], see: ['Estações no ramjet', 'Partes do turbojato'] },
    total: { title: 'Temperatura e pressão totais', body: [
      'O ar em movimento carrega energia cinética. Levado ao repouso sem perdas, essa energia vira calor: a [[Tt:temperatura total]] é a temperatura que o gás atinge então. $$T_t = T\\left(1 + \\frac{\\gamma-1}{2}M^2\\right)$$',
      'A pressão total vem da relação isentrópica: $$\\frac{P_t}{P} = \\left(\\frac{T_t}{T}\\right)^{\\gamma/(\\gamma-1)}$$',
      'No escoamento livre, a elevação causada só pela velocidade de voo é a razão de aríete [[tau_r:τr]]. A Mach 2 e {{h:11:0}}, ela leva o ar de {{T:217}} a {{T:390}} antes que qualquer parte do motor realize trabalho. $$\\tau_r = \\frac{T_{t0}}{T_0} = 1 + \\frac{\\gamma-1}{2}M_0^2$$',
    ], see: ['Compressão de aríete no ramjet'] },
    brayton: { title: 'O ciclo Brayton', body: [
      'Todo motor a jato executa os mesmos quatro processos. No ciclo ideal, compressão e expansão não perdem nada: são isentrópicas.',
      { head: ['Processo', 'Onde acontece'], table: [['Compressão', '0 → 2 → 3: aríete na entrada de ar, depois o compressor'], ['Adição de calor', '3 → 4: a câmara de combustão, a pressão constante'], ['Expansão', '4 → 5 → 9: a turbina, depois o bocal'], ['Rejeição de calor', '9 → 0: o jato quente esfria na atmosfera, a pressão constante']] },
      'Num [[ts:diagrama T–s]], as etapas isentrópicas são retas verticais e o aquecimento a pressão constante é uma curva que sobe. A área que o ciclo envolve é o trabalho líquido por quilograma de ar.',
      'No ciclo ideal, a eficiência térmica depende só da razão de temperatura total da compressão. Num ramjet, $\\tau_c = 1$. $$\\eta_T = 1 - \\frac{1}{\\tau_r\\,\\tau_c}$$',
    ], see: ['Brayton no ramjet', 'Brayton no turbojato'] },
    heat: { title: 'Combustível e calor', body: [
      'A câmara de combustão eleva a temperatura total até [[Tt4]], o ponto mais quente do ciclo e seu principal limite de projeto. O balanço de energia dá a [[f:razão combustível–ar]], com $h_{PR}$ o poder calorífico do combustível ({{H:42.8}}, o mínimo de poder calorífico líquido que o Jet A e o Jet A-1 podem ter): $$f = \\frac{c_p\\,(T_{t4}-T_{t3})}{h_{PR}}$$',
      'A análise de ciclo mede Tt4 em relação ao escoamento livre. Essa razão diz quanta energia o motor consegue colocar em cada quilograma de ar: $$\\tau_\\lambda = \\frac{T_{t4}}{T_0}$$',
      'Num turbojato, a turbina então tira exatamente o trabalho de que o compressor precisa: $$T_{t4}-T_{t5} = T_{t3}-T_{t2}$$',
    ], see: ['Adição de calor no ramjet', 'Turbina no turbojato'] },
    efficiency: { title: 'Eficiência e consumo de combustível', body: [
      'O combustível vira empuxo em duas etapas, e cada uma tem uma eficiência. A [[etaT:eficiência térmica]] é a parcela da energia do combustível que vira energia cinética do gás. A [[etaP:eficiência propulsiva]] é a parcela dessa energia cinética que vira trabalho de empuxo: $$\\eta_P = \\frac{2}{1 + V_9/V_0}$$',
      'Um jato rápido dá muito empuxo por quilograma de ar, mas deixa energia para trás na esteira. Um jato grande e lento é mais eficiente, e é por isso que aviões comerciais usam turbofans. A eficiência global é o produto: $$\\eta_O = \\eta_T\\,\\eta_P$$',
      'Engenheiros comparam o uso de combustível pelo [[S:consumo específico de combustível]], o combustível queimado por unidade de empuxo: $$S = \\frac{f}{F/\\dot m_0}$$',
    ], see: ['Eficiência no ramjet', 'Eficiência no turbojato'] },
    tradeoffs: { title: 'Compromissos de projeto', body: [
      'A compressão aumenta a eficiência, mas também aquece o ar antes da câmara. Com Tt4 fixo, cabe menos combustível, então o empuxo específico tem pico num valor intermediário de compressão.',
      'Num ramjet, toda a compressão vem da velocidade de voo. O empuxo específico tem pico em $$\\tau_r = \\tau_\\lambda^{1/3}$$ Em baixa velocidade ele quase não gera empuxo, então algo precisa colocá-lo em movimento.',
      'Num turbojato, o compressor acrescenta o que a velocidade não dá. Para um dado Mach de voo, o empuxo específico tem pico em $$\\tau_c = \\frac{\\sqrt{\\tau_\\lambda}}{\\tau_r}$$ À medida que M0 sobe, o melhor πc cai. Quando a compressão de aríete sozinha chega a $\\tau_r = \\sqrt{\\tau_\\lambda}$ (cerca de Mach 3 para Tt4 = {{T:1670}}), o melhor πc é 1: qualquer compressor só reduz o empuxo específico, e o ramjet é o motor melhor.',
    ], see: ['Ramjet vs. Mach', 'Turbojato vs. πc'] },
    afterburner: { title: 'Pós-combustão', body: [
      'Depois da turbina, o gás ainda tem a maior parte do oxigênio. Um [[afterburner:pós-combustor]] queima mais combustível nele, a pressão constante, até [[Tt7]], e o bocal o expande a partir daí. Nenhuma turbina vem depois, então Tt7 pode ser bem mais alto que Tt4.',
      'Todo o combustível do motor, por quilograma de ar, depende então só do começo e do fim do aquecimento: $$f = \\frac{c_p\\,T_0\\,(\\tau_{\\lambda AB}-\\tau_r)}{h_{PR}} \\qquad \\tau_{\\lambda AB} = \\frac{T_{t7}}{T_0}$$',
      'O calor entra na menor pressão do motor, então uma parte menor dele vira energia do jato: o empuxo sobe e a [[etaT:eficiência térmica]] cai, e cada newton custa mais combustível. Ligado, o turbojato dá o maior empuxo com uma compressão bem maior, $$\\tau_c = \\frac{1}{2}\\left(\\frac{\\tau_\\lambda}{\\tau_r}+1\\right)$$',
    ], see: ['Pós-combustão no turbojato', 'Empuxo por combustível'] },
    turbofan: { title: 'Turbofan: mais ar, mais devagar', body: [
      'Um turbofan manda parte do ar em volta do núcleo. A [[alpha:razão de bypass]] α conta os quilogramas de ar de bypass por quilograma de ar do núcleo. Uma turbina paga o compressor e o fan: $$\\tau_t = 1-\\frac{\\tau_r}{\\tau_\\lambda}\\left[(\\tau_c-1)+\\alpha(\\tau_f-1)\\right]$$',
      'Dois jatos saem do motor, o jato quente do núcleo a [[V9]] e o jato frio do fan a [[V19]]. Por quilograma de todo o ar, $$\\frac{F}{\\dot m_0} = \\frac{a_0}{1+\\alpha}\\left[\\left(\\frac{V_9}{a_0}-M_0\\right)+\\alpha\\left(\\frac{V_{19}}{a_0}-M_0\\right)\\right]$$',
      'O combustível depende só do núcleo, então passar a mesma energia para mais ar, mais lento, aumenta a [[etaP:eficiência propulsiva]] e reduz o combustível por newton. Daí saem dois ótimos: para um α dado, a melhor razão de pressão do fan iguala os dois jatos, $V_{19} = V_9$; para um fan dado, o menor combustível por newton vem na razão de bypass em que $V_9 = (V_{19}+V_0)/2$.',
    ], see: ['Dois jatos', 'Varredura da razão de bypass'] },
    mixing: { title: 'Escapamentos misturados', body: [
      'Um misturador junta as duas correntes antes de um só bocal. Elas só se encontram na mesma pressão total, então a turbina precisa baixar o núcleo até a pressão do fan: $\\pi_t = \\pi_f/\\pi_c$. O balanço da turbina então fixa a razão de bypass, em vez de deixá-la livre.',
      'A corrente misturada fica com a temperatura média ponderada pela massa, $$T_{t6} = \\frac{T_{t5}+\\alpha\\,T_{t13}}{1+\\alpha}$$ Misturar duas correntes de temperaturas diferentes gera entropia, mesmo sem atrito.',
      'Como as correntes se encontram atrás da turbina, o duto de bypass precisa envolver o núcleo inteiro. Isso custa peso e arrasto num avião de linha, por isso a maioria usa escapamentos separados; num caça, o motor já fica dentro da fuselagem, e o pós-combustor queima a corrente misturada.',
    ], see: ['Mistura no turbofan'] },
    turboprop: { title: 'Turboélice: coeficientes de trabalho', body: [
      'Um turboélice tira quase toda a energia do gás como potência no eixo. A turbina do gerador de gás paga o compressor; uma turbina de potência livre aciona a hélice por uma caixa de redução. O empuxo vem quase todo da hélice, então o ciclo é escrito como trabalho por quilograma de ar, em unidades de cp·T0: $$C = \\frac{F\\,V_0}{\\dot m_0\\,c_p\\,T_0}$$',
      'A hélice transforma potência no eixo em potência de empuxo com eficiência [[etaProp:ηprop]], e o jato do núcleo acrescenta um pouco: $$C_{prop} = \\eta_{prop}\\,\\tau_\\lambda\\,\\tau_{tH}\\,(1-\\tau_{tL}) \\qquad C_{core} = (\\gamma-1)\\,M_0\\left(\\frac{V_9}{a_0}-M_0\\right)$$',
      'Empuxo é potência sobre velocidade, $F/\\dot m_0 = (C_{prop}+C_{core})\\,c_p\\,T_0/V_0$, então um turboélice é mais forte em voo lento. A melhor divisão de potência deixa o jato do núcleo sair a $V_9 = V_0/\\eta_{prop}$.',
    ], see: ['Hélice', 'Varredura da divisão de potência'] },
    ideal: { title: 'O modelo ideal', body: [
      'No modo Ideal, todo número vem do ciclo ideal. Ele acerta as tendências e os limites de cada motor e superestima a eficiência real. Suas hipóteses:',
      { list: [
        'O ar é um gás perfeito com propriedades constantes: $\\gamma = 1{,}4$, $c_p$ = {{s:1004}}.',
        'Entrada de ar, compressor, turbina e bocal são isentrópicos: sem perdas.',
        'A combustão acontece a pressão total constante, e a massa de combustível é desprezada ($f \\ll 1$).',
        'O bocal expande o gás até a pressão externa: $P_9 = P_0$.',
        'Voo na atmosfera padrão (ISA). A altitude define $T_0$: a {{h:11:0}}, $T_0$ = {{T:216.65:2}} e $a_0$ = {{V:295}}.',
        'Poder calorífico do combustível $h_{PR}$ = {{H:42.8}}.',
        'As correntes se misturam por completo a pressão constante, e a eficiência da hélice ηprop é dada, não calculada.',
      ] },
      'Motores reais perdem parte disso em cada componente. Eficiências de componente e perdas de pressão transformam o ciclo ideal no real.',
    ] },
    real: { title: 'O ciclo real', body: [
      'O modo Real mantém as mesmas estações e as mesmas escolhas de projeto, e dá a cada componente uma figura de mérito: 1 para um componente perfeito, um pouco menos para um real. Os valores são típicos de motores atuais, e o grupo Componentes do painel os altera.',
      { head: ['Figura', 'O que mede', 'Típico'], table: [
        ['[[pid:πd]]', 'Entrada de ar: pressão total mantida. Acima de Mach 1 os choques levam mais: $\\eta_r = 1 - 0{,}075\\,(M_0-1)^{1{,}35}$', '0,96 ramjet e turbojato (instalação supersônica), 0,995 turbofan e turboélice (nacele subsônica)'],
        ['[[ec:ec]], [[ef:ef]]', 'Compressor e fan: eficiência politrópica', '0,90, 0,89'],
        ['[[pib:πb]], [[etab:ηb]]', 'Combustor: pressão total mantida, parcela da energia do combustível liberada', '0,95, 0,99'],
        ['[[et:et]], [[etL:etL]]', 'Turbina e a turbina de potência do turboélice: eficiência politrópica', '0,89, 0,90'],
        ['[[etam:ηm]], [[etg:ηg]]', 'Eixo e a caixa de redução do turboélice: potência transmitida', '0,99, 0,99'],
        ['[[piM:πM]], [[M6:M6]]', 'Misturador: pressão total que as paredes mantêm, e o Mach do núcleo na entrada, que define a perda na mistura', '0,98, 0,4'],
        ['[[piAB:πAB]], [[etaAB:ηAB]]', 'Pós-combustor: pressão total mantida, parcela da energia do combustível liberada', '0,95, 0,99'],
        ['[[pin:πn]], [[pifn:πfn]]', 'Bocais: pressão total mantida', '0,97 ramjet e turbojato, 0,995 turbofan e turboélice'],
      ] },
      'Uma eficiência politrópica descreve cada pequeno passo de uma compressão ou expansão. Abaixo de 1, o compressor aquece mais o ar para a mesma razão de pressão, e a turbina precisa de uma queda de pressão maior para o mesmo trabalho: $$\\tau_c = \\pi_c^{(\\gamma-1)/(\\gamma\\,e_c)} \\qquad \\pi_t = \\tau_t^{\\gamma/((\\gamma-1)\\,e_t)}$$',
      'O gás também muda. O ar antes do combustor mantém $\\gamma = 1{,}4$ e $c_p$ = {{s:1004}}; o gás de combustão depois dele tem $\\gamma = 1{,}3$ e $c_p$ = {{s:1239}}. A massa de combustível deixa de ser desprezada: saem do motor $1 + f$ quilogramas para cada quilograma de ar. O turbofan misturado junta os dois fluxos num duto de área constante: quanto mais rápido o gás do núcleo entra nele, mais pressão total a mistura custa. O bocal continua expandindo o gás até a pressão externa; um bocal convergente fixo bloquearia, e no projeto padrão do turbofan daria cerca de 3 % menos empuxo.',
      'No diagrama T–s, compressão e expansão reais se inclinam para a direita: a entropia sobe onde os passos ideais são verticais. No turbofan misturado, o passo de 5 para 6 vai para a esquerda: a entropia por quilograma da mistura é uma média com o ar frio do bypass, embora a mistura acrescente entropia a essa média. Com as figuras típicas, o ciclo real gasta mais combustível por newton; no turboélice, quando cada ciclo roda no seu melhor τt. Seu empuxo específico ainda pode igualar ou passar o ideal: com o mesmo Tt4, o gás de combustão guarda mais energia por quilograma, a massa de combustível sai com o jato, e o combustor precisa de mais combustível para chegar lá. Os melhores projetos também mudam de lugar, então o modo Real encontra cada pico numericamente. No projeto padrão do turboélice, o melhor τt sobe de 0,45 para 0,57, e o mesmo τt é uma queda de pressão maior no gás mais quente: o modo Real começa em 0,6, onde o ideal começa em 0,5.',
    ], see: ['Compressão real no turbojato', 'Varredura real da divisão de potência'] },
    offdesign: { title: 'Voando um motor fixo', body: [
      'O modo Projetar dimensiona um motor novo para cada conjunto de valores. O modo Voar mantém um só motor: suas áreas e as eficiências dos componentes continuam as do ponto de projeto, e só mudam o voo, o acelerador e o pós-combustor. πc, vazão de ar e empuxo viram resultados.',
      'Duas gargantas decidem como ele responde: a entrada da turbina e o bocal. Enquanto as duas estão bloqueadas, a turbina mantém suas razões τt e πt em qualquer voo. O balanço do eixo então prende o compressor a um só número. Com R para o ponto de projeto: $$\\tau_c = 1 + (\\tau_c-1)_R\\,\\frac{T_{t4}/T_{t2}}{(T_{t4}/T_{t2})_R}$$',
      'A entrada bloqueada da turbina também define a vazão de ar. Ela cresce com a pressão que chega à turbina, e gás mais quente ocupa mais espaço: $$\\frac{\\dot m_0}{\\dot m_{0R}} = \\frac{P_0\\,\\pi_r\\,\\pi_d\\,\\pi_c}{(P_0\\,\\pi_r\\,\\pi_d\\,\\pi_c)_R}\\,\\sqrt{\\frac{T_{t4R}}{T_{t4}}}$$',
      'Dois limites protegem o motor. Com ar frio na entrada, em voo lento ou alto, $T_{t4}/T_{t2}$ é alto e o [[pic:compressor]] chega ao limite primeiro, então o controle reduz o acelerador. Com ar quente, em voo rápido, o limite da turbina vem primeiro: [[Tt4]] fica no máximo e πc cai.',
      'Com pouco acelerador e baixa velocidade, o bocal deixa de estar bloqueado. A turbina então expande menos o gás, e o compressor desacelera mais. Abaixo disso, a turbina não mantém o motor girando.',
      'Um [[afterburner:pós-combustor]] não perturba esse equilíbrio. Quando acende, o [[varnozzle:bocal variável]] se abre só o bastante para manter a pressão atrás da turbina, e o núcleo funciona como se nada tivesse mudado.',
      'O modelo mantém constantes as eficiências dos componentes. Longe do ponto de projeto, sobretudo com pouco acelerador, um motor real perde mais do que se vê aqui.',
    ], see: ['Empuxo por velocidade e altitude', 'O gancho do acelerador', 'Casamento'] },
  },

  messages: {
    'compressor-too-hot': 'Sem ciclo: o ar sai do compressor mais quente que Tt4. Aumente Tt4 ou reduza πc.',
    'ram-too-hot': 'Sem ciclo: a compressão de aríete já aquece o ar acima de Tt4. Aumente Tt4 ou voe mais devagar.',
    'turbine-work': 'Sem ciclo: a turbina não consegue fornecer o trabalho que a compressão exige. Reduza πc ou M0 (num turbofan, também πf ou α).',
    'no-thrust': 'Sem empuxo: o jato não é mais rápido que o voo (V9 ≤ V0).',
    'afterburner-cold': 'Sem ciclo: Tt7 não passa da temperatura de saída da turbina, então o pós-combustor não tem o que aquecer. Aumente Tt7.',
    'mixer-pressure': 'Sem ciclo: a turbina não consegue baixar o gás do núcleo até a pressão do bypass e ainda pagar a compressão, então as correntes não se misturam. Reduza πf ou aumente πc.',
    'no-shaft-power': 'Sem potência para a hélice: a turbina para onde só o compressor está pago. Reduza τt.',
    'exhaust-pressure': 'Sem ciclo: as turbinas expandem o gás abaixo da pressão ambiente, então ele não sai pelo bocal. Aumente τt.',
    'mixer-sonic': 'Sem ciclo: o escoamento no misturador chegaria à velocidade do som. Reduza M6, o que aumenta o misturador.',
    'below-idle': 'Acelerador baixo demais: a turbina não mantém este motor girando. Aumente Tt4 ou voe mais rápido.',
    'low-compression': 'Com πc tão baixo, este motor não mantém a rotação em voo. Volte ao projeto e aumente πc.',
    'nozzle-pressure': 'Sem ciclo: o gás chega ao bocal abaixo da pressão ambiente, então não sai. Aumente Tt4 ou reduza o trabalho que a turbina aciona; com πc perto de 1, aumente πc.',
    'at-rest': 'Sem empuxo: parado e sem compressor, nada comprime o ar.',
  },

  sources: [
    { what: [
      'Equação do empuxo', 'Eficiências térmica, propulsiva e global', 'Ciclo Brayton',
      'Temperatura e pressão totais, notação de estações, razões τ e π', 'Hipóteses do ciclo ideal',
      'Propriedades do gás e poder calorífico dos exemplos: γ = 1,4, cp = 1,004 kJ/(kg·K), hPR = 42.800 kJ/kg',
      'Ramjet ideal e seu Mach ótimo', 'Ramjet: ar desacelerado para queimar em velocidade subsônica baixa',
      'Turbojato ideal e sua razão de pressão ótima', 'Turbojato ideal com pós-combustor e sua razão de pressão ótima',
      'Turbofan ideal com escapamentos separados', 'Razão de bypass ótima, V9 = (V19 + V0)/2',
      'Razão de pressão do fan ótima, V9 = V19', 'Turbofan ideal de fluxo misturado com pós-combustão',
      'Turboélice ideal, sua divisão ótima de potência e seu limite perto de Mach 0,7',
      'Figuras dos componentes do ciclo real e seus valores típicos (nível de tecnologia 4)',
      'Turbojato real, com e sem pós-combustor, e a recuperação de pressão de uma entrada supersônica',
      'Turbofan real, escapamentos separados e misturados, e o misturador de área constante', 'Turboélice real e sua expansão ótima na turbina',
      'Turbojato fora do ponto de projeto, com e sem pós-combustor: casamento, vazão de ar e limites',
      'Eficiência da hélice perto de Mach 0,7',
      'Componentes do motor', 'Partes do pós-combustor: barras de injeção, estabilizadores de chama, revestimento, bocal de área variável',
      'Razão de pressão de um estágio de compressor', 'Atmosfera padrão',
    ] },
    { what: [
      'Explicações introdutórias sobre empuxo e partes do motor',
      'Pós-combustor: mais empuxo por muito mais combustível; a área do bocal precisa crescer',
      'Ramjet: sem empuxo parado, combustão em velocidade subsônica',
      'Turboélice: turbina de potência, caixa de redução, uso em baixa velocidade',
      'Caças usam pós-combustor em turbofans de baixo bypass',
    ] },
    { what: ['ISA: 216,65 K de 11 a 20 km, velocidade do som de 295,07 m/s nessa faixa'] },
    { what: ['Poder calorífico líquido do Jet A e do Jet A-1: no mínimo 42,8 MJ/kg'] },
    { what: ['Padrão da indústria para a numeração das estações'] },
    { what: [
      'PT6A-20A, -27, -28, -34: razão de redução 0,0668:1 e 0,0663:1, cerca de 15 para 1',
      'T56 (501-D13): razão de redução 13,54:1',
      'TPE331-14GR, -14HR: razão de redução 22,97:1 e 22,93:1',
    ] },
    { what: [
      '568F: seis pás; usada no ATR 42-500 e no ATR 72-212A',
      '14SF: quatro pás; usada no Dash 8-100, -200 e -300',
    ] },
    { what: ['Razão de bypass dos turbofans de aviões de linha atuais: 4,7 (PW4056) a 12,3 (PW1127G-JM)'] },
    { what: ['Razão de pressão do fan dos motores de aviões de linha da tecnologia atual: 1,46 a 1,6'] },
    { what: ['Turbofan com redução: razão de bypass de 12 ou mais, razão de pressão do fan de 1,3 a 1,4'] },
    { what: ['Turbofan de caça: F100-220 com bypass 0,6, F100-229 com 0,35'] },
    { what: ['Carcaça da turbina resfriada com ar do fan: ela encolhe e a folga nas pontas das pás fecha'] },
    { what: ['Carcaça da turbina de alta pressão resfriada com ar sangrado do motor para fechar a folga nas pontas das pás'] },
  ],
};
