---
layout: default
title: "Pedal Around Chicago. See What Turns Up."
description: "Follow a Divvy ride around Chicago from the morning rush to the evening return, with seven stops in the data."
permalink: /Lionel/
ride_route: /Lionel/route.json
ride_data: /Lionel/story_data.json
---

<header class="hero" markdown="1">

Seven years of Divvy trips, told in one day
{: .kicker}

# Pedal Around Chicago. See What Turns Up.

You unlock a Divvy bike in Lake View on a Friday morning. The lake is quiet, downtown is about to fill up, and you've got all day to get back. Along the way, you'll get caught in the rain, cross the West Side, and find out what a full dock can tell you about the whole system.
{: .lede}

The ride is fictional. The trip records span June 2013 to December 2019.
{: .fine}

Scroll to start riding
{: .scroll-cue}

</header>

<section class="stop" id="unlock" data-stop="unlock" markdown="1">

Start · Unlock
{: .kicker}

At Lake Shore Drive and Belmont Avenue, you hear the dock click open. You head south toward Lincoln Park.
{: .ride-there}

## One bike and 602 places to pick it up

Each dot on the map is a Divvy station in Chicago. The original dataset contains 21.2 million trips, and the trips with known Chicago origins and destinations cover 45 of the city's 77 community areas. The remaining areas are shaded separately throughout the ride.

</section>

<section class="stop" id="rhythms" data-stop="rhythms" markdown="1">

Stop 1 · Daily rhythms and rider types
{: .kicker}

At Clark and North, bikes are already streaming south. You join them. Does the city always pedal in the same direction?
{: .ride-there}

## Lincoln Park sends bikes out. The Loop takes them in.

On weekday mornings, more bikes leave Lincoln Park than arrive. The Loop does the reverse. In the evening, the two areas swap roles. Follow the same hours on the weekend and the weekday pattern fades.

<div class="chart" data-chart="rhythm"></div>

Across the city, Subscribers have two clear weekday peaks, one in the morning and one in the late afternoon. Customers ride more in the middle of the day, especially on weekends. Divvy records each rider's membership category, so we use those labels throughout the ride.

<div class="chart" data-chart="riderHours"></div>

</section>

<section class="stop" id="flow" data-stop="flow" markdown="1">

Stop 2 · Where bikes accumulate
{: .kicker}

You cross the river and reach the Loop with the morning crowd. Now imagine that every trip all day followed the same pattern as this morning's rush.
{: .ride-there}

## If the morning rush never ended, 41% of bikes would be in the Loop.

We take the observed destinations of morning trips and let bikes make another trip using those same patterns, over and over. Eventually the bike shares settle. The Loop holds 41%, the Near North Side 25%, and the Near West Side 18%. This is the model's long-run result under a repeating rush hour.

<div class="chart" data-chart="flow"></div>

Run the same experiment with evening trips and the Loop's share falls to 6%. Lake View and Lincoln Park lead with 17% and 15%. The evening pattern spreads bikes across more areas.
{: data-map="flow-evening"}

</section>

<section class="stop" id="rain" data-stop="rain" markdown="1">

Stop 3 · Rain and rider types
{: .kicker}

You ride south along the lake. By 31st Street in Douglas it's raining, and you look for somewhere to wait it out. How many other riders would do the same?
{: .ride-there}

## In Douglas, Customer trips drop 65% in the rain.

Subscriber trips drop 38% in Douglas. That gap of about 28 percentage points is the widest among the community areas in the overall comparison. Across all 45 areas, the drops are 56% for Customers and 39% for Subscribers.

<div class="chart" data-chart="rain" data-area="35"></div>

We match rainy and dry hours within each area at the same hour and weekday in the same month and year. The analysis covers May through October, and even trace rain counts. Each percentage is measured against that rider group's own dry-weather rate.
{: .caveat}

</section>

<section class="stop" id="trips" data-stop="trips" markdown="1">

Stop 4 · Income and trip starts
{: .kicker}

The sky clears as you continue to Hyde Park. At lunch, you compare this stop with Washington Park just to the west. How much does trip activity vary from one area to the next, and how does it relate to local income?
{: .ride-there}

## Higher-income areas see more Divvy trip starts per resident.

Hyde Park, with an estimated household income of about $60,000, recorded about 17,200 trip starts per 1,000 residents over the study period. Washington Park, at about $28,000, recorded about 1,190. Across the 45 areas the correlation is 0.68.

<div class="chart" data-chart="scatter" data-labels="41,40"></div>

### Who is counted in trips per resident?

A student, commuter, or visitor can start a ride in Hyde Park while living in another area. The numerator counts trips started at local stations and the denominator counts people who live in the area. The result describes how busy the area's docks were relative to its population.

Station coverage, years of service, and proximity to jobs or attractions could all contribute to the income pattern. Household income is measured for the area, so the chart leaves open how much individual residents ride or how much income itself explains.
{: .caveat}

</section>

<section class="stop" id="groups" data-stop="groups" markdown="1">

Stop 5 · Mobility profiles
{: .kicker}

You turn inland toward North Lawndale. A count tells you how many rides start at a dock. To compare how areas move, follow when bikes come and go and how far their destinations spread.
{: .ride-there}

## North Lawndale and Uptown share a bike profile.

We summarize each area's net flow, modeled bike accumulation, and diversity of destinations across four time windows. We standardize those features, reduce them to two principal components, and use K-means to form seven groups. North Lawndale lands with Uptown and Edgewater even though they're far apart.
{: data-map="groups-E"}

<div class="chart" data-chart="groups"></div>

Remember the morning reversal? Lincoln Park and the Loop still land in the same group once the model takes the other patterns into account. The labels summarize similarities in trips. To see how sensitive they are to our choices, we'll revisit them when we return the bike.
{: data-map="groups-C"}

</section>

<section class="stop" id="income" data-stop="income" markdown="1">

Stop 6 · Income and population across the groups
{: .kicker}

From North Lawndale you ride north to East Garfield Park. You already know income relates to the number of starts. Do neighborhoods in the same mobility group also have similar incomes and populations?
{: .ride-there}

## Same bike profile, $42,000 apart.

East Garfield Park shares Group F with Irving Park. Their estimated household incomes differ by about $42,000, and Irving Park has more than twice as many residents. Similar trip patterns can appear in places with very different populations and incomes.

<div class="chart table-view" markdown="1">

| Community area | Estimated household income | Population |
| --- | ---: | ---: |
| East Garfield Park | $25,070 | 19,738 |
| Irving Park | $67,308 | 53,665 |

</div>

The income estimate is a population-weighted average of census-tract median household incomes for 2014–2018, in 2018 dollars.
{: .caveat}

</section>

<section class="stop" id="stations" data-stop="stations" markdown="1">

Stop 7 · Station availability and cluster stability
{: .kicker}

You ride northeast toward Lake View. Back near where you started, you pull up to Clark and Wellington and find the dock full. How often are nearby stations busier when a dock fills up?
{: .ride-there}

## The dock is full. Returns rise nearby.

Stations within 500 m averaged 5.86 returns per hour around a full station, compared with 5.19 around the same station when it had room. That's 13% more. When a station had no bikes, nearby departures averaged about 10% more than when bikes were available.

<div class="chart" data-chart="nearby"></div>

Busy hours can fill one dock and raise returns at its neighbors at the same time. The full dock on this ride illustrates the comparison.
{: .caveat}

### How sensitive are the mobility groups to station availability?

We fit the groups twice using trips with known station snapshots at both ends. In the second run, we keep only trips whose departure and arrival stations each had at least one bike and one free dock at the start of their respective hours. The two runs cover the same 45 community areas. Of the 159 pairs grouped together in the seven-cluster baseline, **102** still shared a group after filtering.

<details class="table-view" id="cluster-counts" markdown="1">
<summary>Compare four, five, and seven clusters</summary>

<div class="scroll" markdown="1">

| Clusters | Silhouette score | Pairs still grouped after filtering | What changes |
| ---: | ---: | ---: | --- |
| 4 | 0.434 | 324 / 324 (100%) | The groups hold up under this filter. The largest contains 22 areas. |
| 5 | 0.397 | 219 / 219 (100%) | The groups also hold up. West Town and the Near West Side form a two-area group. |
| 7 | 0.462 | 102 / 159 (64%) | The groups separate best by silhouette among these three choices. The filter splits 57 previously grouped pairs. |

</div>

Silhouette scores use the notebook's original trip features. The pair comparison uses the two station-availability samples and matches pairs of areas regardless of the cluster label. With four clusters, North Lawndale still shares a group with Uptown and East Garfield Park still shares a group with Irving Park. The citywide income correlation uses the same 45 areas in all three views.

</details>

</section>

<section class="stop" id="lockup" data-stop="lockup" markdown="1">

End · Lock up
{: .kicker}

You find a free dock at Broadway and Belmont, about half a kilometer from where you unlocked. The bike clicks into place.
{: .ride-there}

## Back at Belmont

The morning crowd pulled bikes downtown, and the afternoon carried them back out. Rain changed who was on the road. Crossing the city showed how areas with very different incomes can share a mobility profile. The full dock at the end gives those profiles one more test. Some of the detail in seven groups shifts when we restrict the trips to stations with bikes and room.

</section>
