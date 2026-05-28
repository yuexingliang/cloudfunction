// 抽出 prompt + DeepSeek 流式调用
'use strict'

const axios = require('axios')
const config = require('../config')

function buildPrompts({ name, gender, calendar, birthDate, shichen, topics }) {
  const genderText = gender === 'female' ? '坤造（女）' : '乾造（男）'
  const calendarText = calendar === 'lunar' ? '农历' : '公历'
  const topicLabels = topics.map(t => t.label || t.key).join('、')

  const systemPrompt = `你是一位精通中华传统命理的玄机大师，门下学贯阴阳五行、紫微斗数、八字四柱、奇门遁甲。
请严格基于"中国五行（金木水火土）相生相克"理论展开推演，结合干支纪年、十神、纳音、用神喜忌等命理元素进行综合分析。
要求：
1. 行文古风优雅，多用文言与现代白话穿插，富含中国玄学意象（如"乾坤交泰""水木相生"等）。
2. 必须先给出该命主的【五行格局】（包含天干地支、五行强弱、用神喜忌）。
3. 然后针对用户所问的每一项，按"五行作用 → 流年大运 → 应对之道"三段展开。
4. 最终给出【综合天机箴言】（一段四到六句的偈语式总结）。
5. 用 markdown 标题（##、###）+ 段落组织内容；禁止输出 JSON、代码块。
6. 所有论述均围绕五行展开，不可脱离五行讲玄学。`

  const userPrompt = `命主信息如下：
- 尊讳：${name}
- 阴阳：${genderText}
- 历法：${calendarText}
- 降生甲子：${birthDate}
- 降生时辰：${shichen}
- 所问之事：${topicLabels}

请你结合上述信息，按系统指令展开五行推演，分别为该命主断："${topicLabels}"。`

  return { systemPrompt, userPrompt }
}

// 返回一个流（axios response.data），调用方负责消费
async function streamCompletion({ systemPrompt, userPrompt }) {
  const resp = await axios({
    method: 'POST',
    url: config.deepseek.url,
    responseType: 'stream',
    timeout: 120000,
    headers: {
      Authorization: `Bearer ${config.deepseek.apiKey}`,
      'Content-Type': 'application/json',
      Accept: 'text/event-stream'
    },
    data: {
      model: config.deepseek.model,
      stream: true,
      thinking: { type: 'enabled' },
      reasoning_effort: 'high',
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user',   content: userPrompt }
      ]
    }
  })
  return resp.data
}

module.exports = { buildPrompts, streamCompletion }
