---
layout: default
title: "One ride across Chicago"
---

{% comment %}
HOW TO EDIT THIS PAGE (more in README.md)

- Each <section class="stop" data-stop="KEY"> is one stop of the ride. KEY must match a stop in
  assets/data/route.json, which holds its time, place and position on the map.
- Every stop has the same five parts, in this order:
    1. the ride there        a paragraph followed by {: .ride-there}  (it carries the linking question)
    2. the headline finding  a line starting with ##
    3. the visual            <div class="chart" data-chart="NAME"></div>  (drawn by assets/js/charts.js)
    4. the explanation       one or two normal paragraphs
    5. the caveat            a paragraph followed by {: .caveat}
- Write each paragraph on ONE line, and keep the blank lines around the HTML tags.
- A paragraph followed by {: data-map="flow-evening"} switches the map when the reader reaches it.
- Only use numbers that are in assets/data/story_data.json or in the notebook.
{% endcomment %}

<header class="hero" markdown="1">

Seven years of Divvy trips, told in one day
{: .kicker}

# One ride across Chicago

It is a Friday, a little before seven. You unlock a shared bike in Lincoln Park, and you won't lock it again until tonight. You will stop seven times on the way, and at each stop the city's bikes will tell you something about its neighborhoods.
{: .lede}

The Friday and the cyclist are made up. The numbers are not: they come from every Divvy trip recorded in Chicago between June 2013 and December 2019.
{: .fine}

Scroll to start riding
{: .scroll-cue}

</header>

<section class="stop" data-stop="unlock" markdown="1">

Start · Unlock
{: .kicker}

The dock beeps, the bike rolls back, and the street is still quiet.
{: .ride-there}

## 21.2 million trips, and 32 neighborhoods that never appear

Between June 2013 and December 2019, people took 21.2 million Divvy trips. Each dot on the map is a station: 602 of them inside the city.

Chicago is divided into 77 community areas. Only 45 have a single trip in our data. The other 32, drawn empty on the map, are missing from everything that follows.

**What we left out.** 28 more stations sit just outside the city, in suburbs like Evanston and Oak Park. We dropped the trips that touch them: about 110,000, or 0.5% of the total.
{: .caveat}

</section>

<section class="stop" data-stop="rhythms" markdown="1">

Stop 1 · Daily rhythms
{: .kicker}

You coast a few blocks down Clark Street. Everyone on a bike seems to be heading the same way as you. Is it like this all day?
{: .ride-there}

## On weekday mornings, bikes drain out of Lincoln Park and pour into the Loop. In the evening it reverses.

<div class="chart" data-chart="rhythm"></div>

For every hour of the week, we compared the bikes arriving in a neighborhood with the bikes leaving it. On weekdays, Lincoln Park and the Loop mirror each other: one empties while the other fills, and in the late afternoon they swap roles.

**What this doesn't show.** Arrivals minus departures tells us where bikes pile up, not why people travel.
{: .caveat}

</section>

<section class="stop" data-stop="flow" markdown="1">

Stop 2 · Bike flow
{: .kicker}

You follow the stream south, across the river and into the Loop. We've seen *when* people ride. Where do they go?
{: .ride-there}

## If mornings never ended, 41% of the bikes would end up in the Loop

Imagine the morning rush on repeat. Every bike keeps getting ridden the way bikes are ridden on weekday mornings, trip after trip, forever. After a while the share of bikes in each neighborhood stops changing. In that imaginary city, 41% of the bikes sit in the Loop, 25% in the Near North Side and 18% in the Near West Side.

<div class="chart" data-chart="flow"></div>

Now put the evening rush on repeat instead. The Loop keeps only 6%. Lake View (17%) and Lincoln Park (15%) lead, and the bikes spread out: the three leading neighborhoods hold 84% of the bikes in the morning version and only 43% in the evening one.
{: data-map="flow-evening"}

The morning picture hardly changes over time. In every year from 2013 to 2019, the Loop's share stays between 40% and 43%.

**What this doesn't show.** These are not counts of bikes. They are a model's long-run answer, built only from where trips that start in one time window end. Real mornings stop at ten.
{: .caveat}

</section>

<section class="stop" data-stop="groups" markdown="1">

Stop 3 · Mobility profiles
{: .kicker}

You leave downtown heading northwest, into West Town. If neighborhoods share similar rhythms and flows, can we group them?
{: .ride-there}

## From trips alone, the 45 neighborhoods sort into seven groups

We described each neighborhood only by its bikes: when they arrive and leave, where they would pile up, and how many different places they go. Then an algorithm put similar neighborhoods together, knowing nothing else about the city. West Town, where you are standing, shares Group A with the Near West Side.

<div class="chart" data-chart="groups"></div>

Some pairings are surprising. The Loop and Lincoln Park had opposite rhythms at your first stop, yet both land in Group C, with Lake View and the Near North Side. We have not worked out why.
{: data-map="groups-C"}

Other groups join places that are far apart. Group E puts North Lawndale, on the West Side, with Uptown and Edgewater on the far North Side.
{: data-map="groups-E"}

**What this doesn't show.** The groups describe how bikes move. They don't say that a neighborhood is residential or commercial, and the letters are only labels. Seven is our choice: by the score we used to compare options, two groups fit best, but two groups tell us very little.
{: .caveat}

</section>

<section class="stop" data-stop="income" markdown="1">

Stop 4 · Income and population
{: .kicker}

You turn west, away from the towers, toward East Garfield Park. How do these groups line up with Chicago's income and population patterns?
{: .ride-there}

## Ride west from the Loop and household income falls from $112k to $82k to $25k

<div class="chart" data-chart="income" data-from="flow" data-to="income"></div>

Chicago is flat. The only hill on your ride is this one, and you only see it when height stands for income: $112k in the Loop, $82k in the Near West Side, $25k in East Garfield Park. East Garfield Park is also much smaller, with about 20,000 residents against 63,000 in the Near West Side.

The mobility groups don't follow this slope neatly. East Garfield Park shares Group F with Irving Park ($67k) and Avondale ($61k). Group C, on the other hand, holds four of the seven wealthiest areas in our data.

**How we measured income.** For each community area, we averaged the median household incomes of its census tracts, giving more weight to tracts with more residents (2014 to 2018 survey, in 2018 dollars). That is close to the area's median income, but not the same thing.
{: .caveat}

</section>

<section class="stop" data-stop="trips" markdown="1">

Stop 5 · Income and trip starts
{: .kicker}

The long leg: south and east across the South Side, all the way to Hyde Park. Does income also relate to how many trips start in each neighborhood?
{: .ride-there}

## We expected wealthier neighborhoods to ride less. They ride more.

Our guess was that people with more money would have less use for a shared bike. Across the 45 neighborhoods, it goes the other way: the higher the income, the more trips start there for every 1,000 residents. The correlation is 0.68, on a scale where 0 means no link and 1 a perfect one.

<div class="chart" data-chart="scatter" data-labels="41,32,27"></div>

**Still to check.** This is a pattern across 45 areas, not proof that income makes people ride. Distance from downtown could explain it on its own, and we have not yet looked at trips per station. Trips are counted where they start, whoever the rider is, while residents are counted where they live.
{: .caveat}

</section>

<section class="stop" data-stop="rain" markdown="1">

Stop 6 · Rain and rider types
{: .kicker}

You reach the lake and turn north. Past Kenwood you cross Oakland, one of the 32 areas with no trips, and the sky turns gray. So far, we've compared neighborhoods. What changes within the same neighborhood when it rains?
{: .ride-there}

## Rain cuts Customers' rides by 56% and Subscribers' by 39%

Divvy records two kinds of riders: Subscribers and Customers. We compared rainy hours with dry hours in the same neighborhood at similar times, like two Mondays at 8 a.m. in June. Both ride less in the rain, but Customers lose more than half of their rides.

<div class="chart" data-chart="rain"></div>

The gap between the two is wider in weekday rush hours (15 points) than at the same hours on weekends (11.5 points).

**What this doesn't show.** A wider gap at rush hour fits the idea that many Subscribers ride to work whatever the weather, but it doesn't prove it. We know who holds a subscription, not why they are riding. The comparison covers May to October only, and an hour counts as rainy even with a trace of rain.
{: .caveat}

</section>

<section class="stop" data-stop="stations" markdown="1">

Stop 7 · Station availability
{: .kicker}

The rain stops. You follow the lakefront north, back through Lincoln Park and into Lake View, and roll up to a dock. It is full. Weather changes the conditions for riding. What happens when a station runs out of bikes or return spaces?
{: .ride-there}

## When a station is full, the stations around it get 13% more returns

So you look for another dock, like the ones in blue on the map. In our data, when a station has no free dock, the stations within 500 m receive 5.86 returns an hour instead of 5.19. When a station has no bikes left, the stations around it see 10% more departures.

<div class="chart" data-chart="nearby"></div>

Could full and empty stations be shaping our seven groups? We rebuilt the groups using only trips that had bikes and free docks at both ends. Of the 159 pairs of neighborhoods that shared a group, 102 still did.

**What this doesn't show.** It doesn't show riders switching stations. A busy hour fills a station and brings more trips to the stations around it at the same time, so the two would rise together anyway. And your full dock is part of the story: we did not measure that station on that evening.
{: .caveat}

</section>

<section class="stop" data-stop="lockup" markdown="1">

End · Lock up
{: .kicker}

A few hundred meters away there is a free dock. You push the bike in and wait for the click.
{: .ride-there}

## What the bikes told you today

1. **Neighborhoods breathe.** On weekday mornings bikes drain out of Lincoln Park and pour into the Loop, and in the evening they flow back. If mornings never ended, 41% of the bikes would end up in the Loop; if evenings never ended, 6%.
2. **Trips alone sort the city.** With no labels, the 45 neighborhoods with trips fall into seven groups, and some of them join places far apart.
3. **Wealthier neighborhoods ride more, not less.** Income drops from $112k to $25k on the way west from the Loop, and the areas with higher incomes start more trips per resident (r = 0.68).
4. **Conditions matter.** Rain cuts Customers' rides by 56% and Subscribers' by 39%. Around a full station, nearby returns go up by 13%.

### What bike data can't tell us

- **Part of the map is silent.** 32 of the 77 community areas have no trips, so we can say nothing about them.
- **We see bikes, not people.** We know where a trip starts and ends and whether the rider subscribes. We don't know who they are or why they ride.
- **These are patterns, not causes.** Income, rain and full docks all go together with changes in riding. None of our comparisons proves that one causes the other.
- **The groups depend on our choices.** Seven groups was our decision, and more than a third of the pairings broke up when we kept only trips with bikes and docks at both ends.

</section>
