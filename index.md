---
layout: default
headline: "How Chicago moves by bike"
subtitle: "Seven years of Divvy trips, neighborhood by neighborhood"
scrolly: true
math: true
---

{% comment %}
HOW TO EDIT THIS PAGE
- Write normal Markdown. Text in [brackets] is a placeholder: replace it.
- Inside a <div ... markdown="1"> you can keep writing Markdown (leave a blank line after the opening tag).
- Map steps: each <div class="step" data-step="KEY"> shows the map state KEY from
  assets/data/story_steps.json while the reader scrolls past it. See README.md for the format.
- Figures: see the usage notes at the top of _includes/figure.html
  (a PNG with src="...", or an interactive Plotly .html with iframe="...").
{% endcomment %}

<div class="lede" markdown="1">

[Opening paragraph: hook the reader. Every day thousands of people unlock a Divvy bike somewhere in Chicago and leave it somewhere else. Those trips leave a trace of how the city wakes up, works, goes out and goes home. In this story we follow 21 million trips from 2013 to 2019 to see what they reveal about Chicago's 77 neighborhoods.]

</div>

<section class="scrolly" aria-label="Map of Chicago's community areas, updated as you scroll">
  <div class="scrolly__map" data-scrolly-map></div>
  <div class="scrolly__steps">

<div class="step" data-step="intro" markdown="1">

## Chicago, 77 neighborhoods

[Introduce the 77 community areas and the Divvy network. Say that only 45 areas have Divvy trips in our data, and why that matters.]

</div>

<div class="step" data-step="rhythms" markdown="1">

## 1. Daily rhythms

[We've seen *when* people ride. Contrast the Loop, Lincoln Park and Hyde Park: arrivals vs departures across the 168 hours of the week.]

</div>

<div class="step" data-step="flow-morning" markdown="1">

## 2. Bike flow

[Where do they go? In the weekday morning rush, bikes pile up downtown. Explain the stationary distribution in one sentence, without math: the share of bikes that would end up in each area if people kept riding like this.]

</div>

<div class="step" data-step="flow-evening" markdown="1">

[In the evening the flow reverses and spreads out along the lakefront. The pattern is the same every year from 2013 to 2019.]

</div>

<div class="step" data-step="profiles" markdown="1">

## 3. Mobility profiles

[If neighborhoods share similar rhythms and flows, can we group them? Present the clusters and give each one a name.]

</div>

  </div>
</section>

<div class="section-break" markdown="1">

[A full-width figure between chapters, e.g. the 168-hour net flow of the three contrasting areas:]

{% include figure.html src="/assets/figures/placeholder.svg" alt="Placeholder for a figure" caption="[Caption: what the reader should notice in this figure.]" %}

</div>

<section class="scrolly" aria-label="Map of Chicago's community areas, updated as you scroll">
  <div class="scrolly__map" data-scrolly-map></div>
  <div class="scrolly__steps">

<div class="step" data-step="income" markdown="1">

## 4. Income and population

[How do the mobility groups line up with Chicago's income and population patterns?]

</div>

<div class="step" data-step="trips-income" markdown="1">

## 5. Income and trip starts

[Does income relate to how many trips start in each neighborhood? Trips per resident and per station, and what changes once you account for the distance from downtown.]

</div>

<div class="step" data-step="rain" markdown="1">

## 6. Rain and rider types

[So far we've compared neighborhoods. What changes within the same neighborhood when it rains? Subscribers vs Customers.]

</div>

<div class="step" data-step="stations" markdown="1">

## 7. Station availability

[What happens when a station runs out of bikes or return spaces? Do nearby stations pick up the trips, and do the mobility groups stay the same?]

</div>

  </div>
</section>

<div class="conclusion" markdown="1">

## What the bikes told us

[Conclusion: the 3–4 findings the reader should remember, and the limits of what bike data can say.]

</div>
