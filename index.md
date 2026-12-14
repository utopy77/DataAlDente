---
layout: default
title: "Pedaling Around Chicago’s Neighborhoods"
---

{% comment %}
The section order and data-stop keys match assets/data/route.json.
Place a data-map marker where a paragraph should change the map while scrolling.
{% endcomment %}

<header class="hero" markdown="1">

Chicago · Friday, June 2019
{: .kicker}

# Pedaling Around Chicago’s Neighborhoods

It’s 7:00 on a Friday in Lake View, Chicago. We’re in mid-June 2019, the perfect time to ride around the city. The sky is cloudy, and you can see rain in the far south, but it doesn’t bother you. COVID is still a word you haven’t heard. For now, everything is quiet, but it will get crowded very soon.
{: .lede}

You head toward one of the many Divvy stations around the city, unlock a bike, and start pedaling south. Zooming through the blocks, you begin to wonder how much these shared bikes can tell you about the neighborhoods of your beloved city. We’re going to help you find out, as benevolent, omniscient deities. No, not one of those AI assistants! It’s 2019, they haven’t taken over the world yet. Anyway, it’s going to be a long ride! You won’t lock the bike until tonight, and you’ll stop in eight places, each revealing something new about your city.
{: data-reading-break="true"}

[Start the ride](#unlock){: .scroll-cue}

</header>

<section class="stop" id="unlock" data-stop="unlock" markdown="1">

## Data Preparation

For now, you’re still in Lake View, and you spot several other stations on your way.
{: .ride-there}

Indeed! Divvy started in 2013 and grew into a network of around 600 stations. We combined the historical Divvy trip records from 2013 to 2019 into one big dataset of more than 21 million trips! What do they reveal about Chicago’s neighborhoods?

We use a dataset mapping Chicago’s 77 community areas, which you’ll see throughout the ride. Only 45 have recorded trip starts in our data, so we focus on those. There are also 28 stations outside the community area boundaries. Filtering out trips without a known community area at both ends removes roughly 110,000 trips, or 0.5% of the total. We group the remaining stations by community area. From now on, these are the areas we mean when we talk about neighborhoods.
{: data-reading-break="true"}

</section>

<section class="stop" id="rhythms" data-stop="rhythms" markdown="1">

## Daily Rhythms

You continue south, toward the rain. It’s now 7:45, and the bike lanes are filling with people heading to work. Many are going in the same direction as you, toward the Loop. You start to wonder how bikes flow between communities.
{: .ride-there}

We analyzed these movements using the normalized net flow for each area and hour.
{: data-reading-break="true"}

<div class="formula" markdown="0">
<math display="block" aria-label="F equals arrivals minus departures divided by arrivals plus departures">
  <mi>F</mi><mo>=</mo>
  <mfrac><mrow><mi>A</mi><mo>−</mo><mi>D</mi></mrow><mrow><mi>A</mi><mo>+</mo><mi>D</mi></mrow></mfrac>
</math>
</div>

Here, <var>A</var> is the number of arrivals and <var>D</var> the number of departures. The flow is positive when more trips end than start in a community, reaching +1 when there are only arrivals and −1 when there are only departures. When there are zero trips, we set it to zero.

Over a typical week, flows in Lincoln Park and the Loop are almost opposite, especially on weekdays. Around 8 AM, Lincoln Park loses bikes and the Loop gains them. Around 5 PM, the pattern reverses. This suggests that commuting plays an important role in Divvy use.
{: data-reading-break="true"}

<div class="chart rhythm-chart" data-chart="rhythms" data-source="{{ '/assets/figures/weekly-flows.png' | relative_url }}"></div>

To explore this idea, we compared hourly ride counts for Subscribers and Customers, Divvy’s term for casual riders. On weekdays, Subscribers show two clear peaks, around 8 AM and 5 PM. On weekends, both rider types follow more similar patterns, with most activity around the middle of the day.
{: data-reading-break="true"}

<div class="chart rhythm-chart" data-chart="riderProfiles" data-source="{{ '/assets/figures/rider-profiles.png' | relative_url }}"></div>

This supports our commuting hypothesis, particularly for Subscribers. The Loop gains bikes in the morning and loses them in the evening, consistent with riders traveling to and from a job center. As those riders move around Chicago, they also redistribute its shared bikes. Let’s follow them into the Loop.
{: data-reading-break="true"}

</section>

<section class="stop" id="flow" data-stop="flow" markdown="1">

## Bike Accumulation

10:00. You enter the Loop. The number of cyclists finally starts to drop, but many stations look full. Could the outer communities be running short of bikes? As you cycle along the quieter bike lanes, you wonder what would happen if the morning rush never ended. Would the Loop be completely overwhelmed?
{: .ride-there}

To answer your question, we selected four time windows.
{: data-reading-break="true"}

- Weekday morning rush, 7–10 AM
- Weekday evening rush, 4–7 PM
- Friday–Saturday night, Friday at 9 PM to Saturday at 3 AM
- Weekend afternoon, 12–7 PM

For each window, we built a transition matrix containing the probability that a trip starting in one community ends in each of the others, or in the same community. We then calculated the long-run distribution that would result if bikes kept moving according to those same probabilities, with a small adjustment to let bikes escape otherwise isolated areas.

If the morning rush continued indefinitely, 41.0% of bikes would end up in the Loop. In the recorded trips, 30.5% of morning-rush arrivals are in the Loop.
{: data-reading-break="true"}

<div class="chart" data-chart="flow"></div>

In the evening, the long-run share in the Loop falls to 5.8%, and the observed share of arrivals falls to 12.4%. Both figures shift in the same direction. The model gives a more extreme result because it repeats the same movement pattern indefinitely.
{: data-map="flow-evening" data-map-once="true" data-reading-break="true"}

The daily commute redistributes bikes across Chicago, but the working day isn’t the only thing setting the pace. As you leave the Loop and head south, the weather is about to have its say.

</section>

<section class="stop" id="rain" data-stop="rain" markdown="1">

## Rain {#rain-heading}

12:30. You left the Loop two and a half hours ago, crossed the Near South Side, and are now pedaling around Douglas. The rain you saw earlier is pouring down, so you stop at a nearby Starbucks to let it pass and grab a bite. As you watch raindrops slide down the window, you spare a thought for the people still riding Divvy bikes in this weather.
{: .ride-there}

How much does rain affect bike use for Subscribers and Customers? We used weather reports from Chicago Midway Airport covering 2013 to 2019, treating them as representative of conditions across the city. We focused on May through October to reduce the influence of snow, ice and cold weather.
{: data-reading-break="true"}

For each rider type, we compared rides starting in the same neighborhood during rainy and dry hours in the same month and year, on the same day of the week and at the same hour of the day. We then calculated the percentage decrease in average rides per hour, using each rider type’s dry-weather average as the baseline.

<div class="formula" markdown="0">
<math display="block" aria-label="Percentage decrease equals 100 times dry rides per hour minus rainy rides per hour, divided by dry rides per hour">
  <mi>D</mi><mo>=</mo><mn>100</mn><mo>×</mo>
  <mfrac>
    <mrow><msub><mover><mi>T</mi><mo>¯</mo></mover><mtext>dry</mtext></msub><mo>−</mo><msub><mover><mi>T</mi><mo>¯</mo></mover><mtext>rain</mtext></msub></mrow>
    <msub><mover><mi>T</mi><mo>¯</mo></mover><mtext>dry</mtext></msub>
  </mfrac>
</math>
</div>

In all 45 areas with comparable data for both rider types, we see fewer rides when it rains. The decrease ranges from 27% to 78% for Customers and from 17% to 52% for Subscribers. Overall, the decrease is 56% for Customers and 39% for Subscribers.
{: data-reading-break="true"}

<div class="chart" data-chart="rain"></div>

{% include figure.html src="/assets/figures/rain-by-area.png" width="931" height="608" alt="Maps of the percentage drop in rides by community area. Customers generally cut back more than Subscribers." %}

The gap between the two rider types is slightly larger during weekday rush hours (15.1 percentage points) than at the same hours on weekends (11.5 percentage points). Many Subscribers may have less flexibility if they cycle to work. We don’t know the purpose of each trip, and we haven’t tested whether the difference between the gaps could arise by chance.
{: data-reading-break="true"}

Subscribers seem more willing to keep cycling through the rain. Could transport costs be part of the reason? As you hop back on your bike, you start to wonder how bike use relates to income across Chicago’s neighborhoods.

</section>

<section class="stop" id="income" data-stop="income" markdown="1">

## Income per Trip

You continue south with the lake on your left until you reach Hyde Park. You see more people on bikes and realize you’re near the University of Chicago, surrounded by green parks. Is there a link between neighborhood income and shared bike use across the city?
{: .ride-there}

Chicago’s census data use different boundaries from the community areas on our map. We use a point inside each census tract to assign it to a community area, then sum the tract populations and estimate household income for the area with this weighted average.
{: data-reading-break="true"}

<div class="formula" markdown="0">
<math display="block" aria-label="Estimated household income equals the sum of each tract's population times its median household income, divided by total population">
  <mi>I</mi><mo>=</mo>
  <mfrac>
    <mrow><msub><mo>∑</mo><mi>i</mi></msub><msub><mi>p</mi><mi>i</mi></msub><msub><mi>I</mi><mi>i</mi></msub></mrow>
    <mrow><msub><mo>∑</mo><mi>i</mi></msub><msub><mi>p</mi><mi>i</mi></msub></mrow>
  </mfrac>
</math>
</div>

Here, <var>p</var><sub>i</sub> is the population of tract <var>i</var>, and <var>I</var><sub>i</sub> is its median household income. The census estimates cover 2014–2018.

Weekday morning departures and evening arrivals may reflect trips from and toward home. We calculate trips per 1,000 residents for each of these windows and compare the rates with neighborhood income using Pearson’s correlation. Since 24 of the 45 areas only recorded their first trips in 2015 or 2016, we also repeat the comparison using 2017–2019, when all 45 areas had bikes.
{: data-reading-break="true"}

<div class="chart" data-chart="income"></div>

Both measures are positively correlated with income. For 2017–2019, the correlations are 0.66 for morning departures and 0.71 for evening arrivals. In a separate comparison using departures per station per estimated operating day, the correlation with income is 0.81 for 2013–2019 and 0.80 for 2017–2019.
{: data-reading-break="true"}

The income estimates describe neighborhoods. We can’t identify where individual riders live, and other factors, such as distance from downtown, could help explain the relationships.
{: .caveat}

</section>

<section class="stop stop--draft" id="groups" data-stop="groups" markdown="1">

## Mobility Profiles

</section>

<section class="stop stop--draft" id="incomeProfiles" data-stop="incomeProfiles" markdown="1">

## Income and Profiles

</section>

<section class="stop stop--draft" id="stations" data-stop="stations" markdown="1">

## Station Availability

</section>
