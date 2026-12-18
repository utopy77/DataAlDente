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

It’s 7:00 AM on a Friday in Lake View, Chicago. We’re in mid-June 2019, the perfect time to ride around the city. The sky is cloudy, and you can see rain in the far south, but it doesn’t bother you. COVID is still a word you haven’t heard. For now, everything is quiet, but it will get crowded very soon.
{: .lede}

You head toward one of the many Divvy stations around the city, unlock a bike, and start pedaling south. Zooming through the blocks, you begin to wonder how much these shared bikes can tell you about the neighborhoods of your beloved city. We’re going to help you find out, as benevolent, omniscient deities. No, not one of those AI assistants! It’s 2019, they haven’t taken over the world yet. Anyway, it’s going to be a long ride! You won’t lock the bike until tonight, and you’ll stop in eight places, each revealing something new about your city.

[Start the ride](#unlock){: .scroll-cue}

</header>

<section class="stop" id="unlock" data-stop="unlock" markdown="1">

## Data Preparation

For now, you’re still in Lake View, and you spot several other stations on your way.
{: .ride-there}

Indeed! Divvy started in 2013 and grew into a network of around 600 stations. We combined the historical Divvy trip records from 2013 to 2019 <a class="source-ref" href="#source-1" aria-label="Source 1, Divvy trip records">[1]</a> into one big dataset of more than 21 million trips! However, what you really want to know is what they reveal about Chicago’s neighborhoods.

So we found another dataset mapping its 77 community areas <a class="source-ref" href="#source-2" aria-label="Source 2, Chicago community area boundaries">[2]</a>, which will be shown on the map throughout your ride. Only 45 of them have recorded trip starts in our data, so the others won’t be included in our analysis. We use historical Divvy station records <a class="source-ref" href="#source-3" aria-label="Source 3, historical Divvy station records">[3]</a> to locate the stations. In addition, 28 stations are outside the community area boundaries. Filtering out trips without a known community area at both ends removes roughly 110,000 trips, or just 0.5% of the total. We then group the remaining stations by community area. From now on, these are the areas we mean when we talk about neighborhoods.

</section>

<section class="stop" id="rhythms" data-stop="rhythms" markdown="1">

## Daily Rhythms

You continue south, toward the rain. The bike lanes are filling with people heading to work. Many are going in the same direction as you, toward the Loop. So many, in fact, that you start to wonder how bikes flow between the communities.
{: .ride-there}

We analyzed these movements using the normalized net flow for each area and hour:

<div class="formula" markdown="0">
<math display="block" aria-label="F equals arrivals minus departures divided by arrivals plus departures">
  <mi>F</mi><mo>=</mo>
  <mfrac><mrow><mi>A</mi><mo>−</mo><mi>D</mi></mrow><mrow><mi>A</mi><mo>+</mo><mi>D</mi></mrow></mfrac>
</math>
</div>

Here, <var>A</var> is the number of arrivals and <var>D</var> the number of departures. <var>F</var> is positive when more trips end than start in a community, reaching +1 when there are only arrivals and −1 when there are only departures. When there are no trips, we set it to zero.

We then compared Lincoln Park and the Loop over a typical week. Their flows are almost opposite, especially on weekdays. On weekdays around 8 AM, the normalized net flow averages −34.7% in Lincoln Park and +39.5% in the Loop. Around 5 PM, the pattern reverses, with +22.8% and −34.7%, respectively. This suggests that commuting plays an important role in Divvy use.

<div class="chart rhythm-chart" data-chart="rhythms" data-source="{{ '/assets/figures/weekly-flows.png' | relative_url }}"></div>

To explore this idea, we compared hourly ride counts for Subscribers and Customers, Divvy’s term for casual riders. On weekdays, Subscribers show two clear peaks, around 8 AM and 5 PM. On weekends, both rider types follow more similar patterns, with most activity around the middle of the day.

<div class="chart rhythm-chart" data-chart="riderProfiles" data-source="{{ '/assets/figures/rider-profiles.png' | relative_url }}"></div>

This further supports our commuting hypothesis, particularly for Subscribers. The Loop gains bikes in the morning and loses them in the evening, consistent with riders traveling to and from a job center. These commuting patterns don’t just move people around Chicago: they also redistribute its shared bikes. Let’s follow them into the Loop.

</section>

<section class="stop" id="flow" data-stop="flow" markdown="1">

## Bike Accumulation

You enter the Loop. The number of cyclists finally starts to drop, but many stations look full. Could the outer communities be running short of bikes? As you cycle along the quieter bike lanes, you wonder what would happen if the morning rush never ended. Would the Loop be completely overwhelmed?
{: .ride-there}

To answer your question, we first selected four time windows:

- Weekday morning rush: 7–10 AM
- Weekday evening rush: 4–7 PM
- Friday–Saturday night: Friday at 9 PM to Saturday at 3 AM
- Weekend afternoon: 12–7 PM

For each window, we built a transition matrix containing the probability that a trip starting in one community ends in each of the others, or in the same community. We then calculated the long-run distribution that would result if bikes kept moving according to those same probabilities, with a small adjustment to prevent them from becoming permanently trapped in the model. Finally, we compared this hypothetical distribution with the arrival shares observed in the data. The graph below compares the predicted and observed distributions for the six community areas with the most observed morning-rush arrivals.

<div class="chart" data-chart="flow" data-source="{{ '/assets/figures/arrival-shares.png' | relative_url }}"></div>

According to our model, if the morning rush continued indefinitely, 41% of the bikes would end up in the Loop, compared with only 5.8% if the evening rush continued instead. In the recorded trips, 30.5% of morning-rush arrivals are in the Loop, compared with 12.4% in the evening. These measure different things, but show a similar shift: our model makes the concentration more extreme by repeating the same movement pattern indefinitely.
{: data-map="flow-evening" data-map-once="true"}

The daily commute redistributes bikes across Chicago, but the working day isn’t the only thing setting the pace. As you leave the Loop and head south, the weather is about to have its say.

</section>

<section class="stop" id="rain" data-stop="rain" markdown="1">

## Riding Through the Rain {#rain-heading}

About an hour after leaving the Loop, you’ve crossed the Near South Side and reached Douglas. The rain you saw earlier is pouring down, so you stop at a nearby Starbucks to let it pass and grab a bite. As you watch raindrops slide down the window, you spare a thought for the people still riding Divvy bikes in this weather.
{: .ride-there}

Now let’s see how much rain affects bike use for Subscribers and Customers. We used weather reports from Chicago Midway Airport covering 2013 to 2019 <a class="source-ref" href="#source-4" aria-label="Source 4, NOAA weather observations">[4]</a>, treating them as representative of conditions across the city. We focused on May through October, when temperatures are generally warmer, to reduce the influence of snow, ice, and cold weather.

For each rider type, we compared rides starting in the same neighborhood during rainy and dry hours in the same month and year, on the same day of the week and at the same hour of the day. We then calculated the percentage decrease in average rides per hour:

<div class="formula" markdown="0">
<math display="block" aria-label="Percentage decrease equals 100 times dry rides per hour minus rainy rides per hour, divided by dry rides per hour">
  <mi>D</mi><mo>=</mo><mn>100</mn><mo>×</mo>
  <mfrac>
    <mrow><msub><mover><mi>T</mi><mo>¯</mo></mover><mtext>dry</mtext></msub><mo>−</mo><msub><mover><mi>T</mi><mo>¯</mo></mover><mtext>rain</mtext></msub></mrow>
    <msub><mover><mi>T</mi><mo>¯</mo></mover><mtext>dry</mtext></msub>
  </mfrac>
</math>
</div>

Here, <var>T̄</var><sub>dry</sub> and <var>T̄</var><sub>rain</sub> are the average numbers of rides per hour in dry and rainy conditions.

In all 45 areas with comparable data for both rider types, we see fewer rides when it rains. **Overall, rides per hour drop by 56% for Customers and 39% for Subscribers.**

<div class="chart" data-chart="rain" data-source="{{ '/assets/figures/rain-rider-types.png' | relative_url }}"></div>

<div class="map-overview-entry">
  <button class="btn map-overview-open" type="button" data-map-overview-open aria-controls="map-overview-controls" aria-expanded="false" hidden><span data-map-overview-action>See rain across Chicago</span> <span class="map-overview-open__icon" aria-hidden="true">↗</span></button>
</div>

We also find that the gap between the two rider types is slightly larger during weekday rush hours (15.1 percentage points) than during the same hours on weekends (11.5 percentage points). To see whether this difference of 3.7 percentage points could arise by chance, we recalculated it 10,000 times on randomly redrawn months. We obtain a 95% confidence interval from −2.0 to 9.7 percentage points, which includes zero, so we cannot conclude that the gap is really larger during rush hours. The overall difference between the two rider types is much clearer: Customers lose between 52% and 60% of their rides, and Subscribers between 36% and 42%. This is consistent with our hypothesis that many Subscribers use Divvy to get to work and may therefore be less flexible about cycling when it rains, although we don’t know the purpose of each trip.
{: #rain-map-reading data-map-overview-resume=""}

Subscribers seem more willing to keep cycling through the rain. Could transport costs be part of the reason? As you hop back on your bike, you start to wonder how bike use relates to income across Chicago’s neighborhoods.
{: #rain-ride-on data-map-overview-end=""}

</section>

<section class="stop" id="income" data-stop="income" markdown="1">

## Income vs Ridership

You continue riding south, keeping the lake on your left. You reach Hyde Park and finally start thinking about heading home, so you turn inland. With its green parks and views of the lake, the neighborhood feels noticeably upscale, and you see a lot of bikes around you. As you enter Washington Park, the homes look more modest, and you pass far fewer bikes. Could there be a link between a neighborhood’s income and how much people use shared bikes?
{: .ride-there}

To explore the relationship between area income and bike usage, we pulled income data from the U.S. Census Bureau’s 2014–2018 American Community Survey <a class="source-ref" href="#source-5" aria-label="Source 5, American Community Survey">[5]</a>. Because it uses census tracts rather than neighborhoods, we used the 2018 TIGER/Line tract boundaries <a class="source-ref" href="#source-6" aria-label="Source 6, TIGER/Line census tract boundaries">[6]</a> to map each census tract to its corresponding community area. We used median household income, which is less sensitive to outliers than the mean, and accounted for population differences by computing a population-weighted estimate for each community area:

<div class="formula" markdown="0">
<math display="block" aria-label="Estimated household income equals the sum of each tract's population times its median household income, divided by total population">
  <mi>I</mi><mo>=</mo>
  <mfrac>
    <mrow><msub><mo>∑</mo><mi>i</mi></msub><msub><mi>p</mi><mi>i</mi></msub><msub><mi>I</mi><mi>i</mi></msub></mrow>
    <mrow><msub><mo>∑</mo><mi>i</mi></msub><msub><mi>p</mi><mi>i</mi></msub></mrow>
  </mfrac>
</math>
</div>

where <var>p</var><sub>i</sub> is the population of tract <var>i</var> and <var>I</var><sub>i</sub> is its median household income.

<div class="map-overview-entry">
  <button class="btn map-overview-open" type="button" data-map-overview-open aria-controls="map-overview-controls" aria-expanded="false" hidden><span data-map-overview-action>See household income across Chicago</span> <span class="map-overview-open__icon" aria-hidden="true">↗</span></button>
</div>

Although we don’t know where riders actually live, we can treat weekday morning departures and evening arrivals as proxies for residents commuting from and returning to their home neighborhood. We calculated trips per 1,000 residents and compared them with our estimated median household income using Pearson correlation. The results show a positive correlation between both morning and evening trips and median income.
{: data-map-overview-resume=""}

*Note: We consider both 2013–2019 and 2017–2019 because 24 of the 45 areas only recorded their first departures in 2015 or 2016, so their totals cover fewer years. By 2017, all 45 areas were active.*

<div class="chart" data-chart="income" data-source="{{ '/assets/figures/income-ride-rates.png' | relative_url }}"></div>

To look at this from another angle, we accounted for the number of stations in each area and how long they had been active by measuring **departures per station per operating day**, and correlated this metric with median income using Pearson correlation. We find a strong positive correlation of 0.81 (2013–2019) and 0.80 (2017–2019). Neighborhoods close to downtown tend to have both higher incomes and more rides, so we repeated the calculation after removing the effect of distance from downtown: the correlation only goes from 0.81 to 0.77. Of course, these results still do not show a causal relationship, as other factors that we did not measure could also play a role. So far, we've looked at how much people ride in each neighborhood. But what if we grouped neighborhoods based on when and where people ride instead?
{: data-map-overview-end=""}

</section>

<section class="stop" id="groups" data-stop="groups" markdown="1">

## Mobility Profiles

You steer north, making your way back through the city. You peacefully go through Fuller Park, Armour Square, and Bridgeport. When you arrive in the Lower West Side, you can’t help but think that all these communities seem to have the same bike flows. In each one, riders are heading home from the city center, in the opposite direction from you. Couldn’t all those neighborhoods be grouped under a single profile?
{: .ride-there}

To answer this question, we combined the mobility features we’ve studied so far across our four time windows: **normalized net flow, stationary probability, and transition entropy** (which measures how spread out the destination probabilities in our transition matrix are), giving us 12 features in total. To visualize similarities between community areas, we projected these standardized features onto a two-dimensional plot using PCA:

<div class="chart" data-chart="mobilityPca" data-source="{{ '/assets/figures/mobility-pca.html' | relative_url }}"></div>

Keep in mind, however, that these first two principal components explain only around **54% of the total variance**. To group the areas into mobility profiles, we then applied K-means and used the silhouette score to evaluate how well separated the clusters are and choose a meaningful number of clusters.

<div class="chart" data-chart="mobilitySilhouette" data-source="{{ '/assets/figures/silhouette-scores.png' | relative_url }}"></div>

Clustering on the first two principal components gives the highest silhouette scores (orange curve), but leaves out 46% of the total variance. When we evaluate these same clusters in the full 12-feature space (green curve), their scores fall below those obtained by applying K-means directly to all 12 standardized features (blue curve) for four through eight clusters. We therefore decided to keep all 12 features for our clustering.

Looking at the blue curve, the highest silhouette score is obtained with k = 2, but two groups seem too few to capture the diversity of Chicago’s mobility patterns. We instead chose k = 5, which achieves a slightly higher score than k = 4 (0.301 compared with 0.292) while allowing us to distinguish more mobility patterns.

<div data-chart="mobilityResults"></div>

### Explore the five mobility profiles

<div class="map-overview-entry profile-map-entry">
  <button class="btn map-overview-open" type="button" data-map-overview-open aria-controls="map-overview-controls" aria-expanded="false" hidden><span data-map-overview-action>Explore profiles on the map</span> <span class="map-overview-open__icon" aria-hidden="true">↗</span></button>
</div>

We interpret the results as follows:

<div class="profile-cards" data-profile-cards markdown="1">

<div class="profile-card" data-profile-id="0" markdown="1">

#### Morning outflow and evening inflow

The median normalized flow is −0.188 in the morning and +0.137 in the evening, suggesting mainly residential areas where people leave in the morning and return home in the evening.

</div>

<div class="profile-card" data-profile-id="1" markdown="1">

#### Low transition entropy

This cluster has the lowest median transition entropy in all four windows, suggesting that people tend to travel to the same few destinations. However, this could also be partly explained by the small number of departures.

</div>

<div class="profile-card" data-profile-id="2" markdown="1">

#### Evening concentration

These areas have the highest median stationary probability in the evening (0.125), a pattern consistent with people returning home or going out after work.

</div>

<div class="profile-card" data-profile-id="3" markdown="1">

#### Strong morning inflow and evening outflow

This cluster contains only North Lawndale, with a normalized flow of +0.533 in the morning and −0.438 in the evening. However, with only 9,286 departures recorded over the entire period, we treat it as a low-volume outlier rather than a distinct mobility profile. As we will see later, this cluster is also sensitive to changes in the dataset.

</div>

<div class="profile-card" data-profile-id="4" markdown="1">

#### Morning concentration

This group has the highest median stationary probability in the morning (0.330). Given the central location of its communities, this concentration of bikes is likely linked to work-related trips.

</div>

</div>

We can group 45 of Chicago’s 77 community areas using the recorded trips. The map leaves the other areas gray. As you ride on, you wonder whether the groups also differ in income.
{: data-map-overview-resume="" data-map-overview-end=""}

</section>

<section class="stop" id="incomeProfiles" data-stop="incomeProfiles" markdown="1">

## Income vs Mobility Profiles

You’ve now traveled more than 30 km! You’re starting to feel tired, so you stop in Chicago’s famous Little Italy, located in the Near West Side, for a well-deserved meal. As our clustering suggests, the neighborhood is lively as happy hour winds down, yet you also notice its upscale restaurants and well-kept streets. Could our mobility-based clusters also reflect differences in income across the city?
{: .ride-there}

To find out, we compared our mobility clusters using the same income data as before. We applied the **Kruskal–Wallis test**, which ranks community areas by income and measures how differently these ranks are distributed across clusters. To assess whether these differences could arise by chance, we randomly redistributed the incomes among the clusters 100,000 times, keeping their sizes unchanged.

<div class="chart" data-chart="incomeProfiles" data-source="{{ '/assets/figures/income-by-cluster.png' | relative_url }}"></div>

Clusters 4 and 2 (of which Near West Side is part) stand out, with median incomes of around $105,000 and $97,000, respectively. Approximately 0.01% of our random redistributions produce differences at least as pronounced as those observed (p = 0.0001), suggesting a link between income and mobility profiles.

However, when we remove these two wealthier clusters, the statistical evidence becomes much weaker (p = 0.0398). Given this and the small size of some clusters, our mobility profiles seem to capture socioeconomic differences among the wealthiest neighborhoods, but the relationship is less clear across the rest of the city. We chose which clusters to remove after seeing the results, so this second test is exploratory.

</section>

<section class="stop" id="stations" data-stop="stations" markdown="1">

## Station Availability

It’s finally time to dock your bike after a long day exploring Chicago. You ride back toward Lake View, where your journey began, only to find that all the docks at a Divvy station are full. You check the app: the nearest open dock is just a bit farther north, in Uptown. How often does this happen?
{: .ride-there}

We distinguish three station conditions: **full** (no free docks), **empty** (no bikes), and **available** (at least one bike and one free dock). We determine these conditions from historical Divvy station records <a class="source-ref" href="#source-3" aria-label="Source 3, historical Divvy station records">[3]</a>. Across all observed station-hours, stations are available 95.04% of the time, empty 3.15% of the time, and full 1.81% of the time. In the first two cases, riders may have to use a nearby station instead. We count departures and arrivals at stations within a 500 m radius when a station is empty or full, respectively, compared with when it is available. To ensure comparable conditions, we compare the same station at the same hour and on the same day of the week, within the same month and year (for example, two Mondays at 08:00 in June 2018), keeping only groups where both conditions occur. Averaging the differences across these groups, we find roughly 0.66 more departures per hour at nearby stations when a station is empty, and 0.67 more returns per hour when it is full.

<div class="chart" data-chart="stationNearby"></div>

### Do the mobility profiles change?
{: data-detour-end=""}

Let’s now check whether station availability affects our mobility profiles. We run the same clustering twice: once using all trips with station availability information at both ends, and once keeping only those where both the start and end stations were available.

<div class="chart" data-chart="stationProfiles"></div>

<div class="map-overview-entry">
  <button class="btn map-overview-open" type="button" data-map-overview-open aria-controls="map-overview-controls" aria-expanded="false" hidden><span data-map-overview-action>Compare the profiles on the map</span> <span class="map-overview-open__icon" aria-hidden="true">↗</span></button>
</div>

Both runs produce identical clusters. Compared with our original clustering, only Hermosa shifts into Cluster 3, the low-volume outlier identified earlier. This suggests that our mobility profiles are relatively robust to changes in station availability.
{: data-map-overview-resume=""}

You find an open dock in Uptown and click the bike into place.
{: .ride-there data-map-overview-end=""}

</section>

<section class="stop" id="conclusion" data-time="21:00" markdown="1">

## Conclusion {#conclusion-heading}

The day is coming to an end. You’ve cycled about the distance of a marathon through Chicago, and you’re exhausted. As you lock your Divvy bike, you think back on what the ride taught you about the city.
{: .ride-there}

So, how much can shared bikes tell you about your city? More than you expected. Without knowing anything about the riders, their trips alone show which neighborhoods fill up in the morning and which ones empty, when the city commutes and when it relaxes, and where bikes pile up if nobody moves them back. They also follow the city’s wealth: neighborhoods with higher incomes ride more, even after accounting for how close they are to downtown.

But the bikes don’t tell you everything. They can’t say why someone is riding, where that person lives, or whether a neighborhood rides more *because* it is wealthier. And they only speak for the 45 community areas where Divvy trips started, out of Chicago’s 77. Here is what the ride taught you, stop by stop:

* **Commuting sets the city's pulse:** On weekdays, Subscriber trips peak around 8 AM and 5 PM. Looking at all riders, more bikes leave Lincoln Park than arrive in the morning, while the opposite happens in the Loop. In the evening, the pattern reverses.
* **Flows concentrate bikes downtown:** In the morning rush, 30.5% of trips end in the Loop. If that pattern repeated without anyone moving the bikes back, our model puts 41% of them there.
* **Weather hits casual riders harder:** Rain reduces trips across all 45 neighborhoods with comparable data, but Customers drop much more sharply (56% overall) than Subscribers (39%). The observed gap is larger during weekday rush hours than during the same hours on weekends, but this difference could have arisen by chance.
* **Usage aligns with income, with caveats:** Neighborhoods with higher median household income show higher bike activity, particularly in trips per station per day (correlation of 0.81 in 2013–2019 and 0.80 in 2017–2019), and the link remains after accounting for distance from downtown (0.77). This still does not show that income causes bike use.
* **Bike flows reveal five mobility profiles:** Grouping neighborhoods by when and where their bikes move gives five profiles. The groups overlap, so they are a rough guide and not sharp categories. Two central groups stand out: bikes gather in one during the morning rush and in the other during the evening rush, and both have much higher household incomes than the rest.
* **Local dock limits don’t break the bigger picture:** Stations within 500 m see more trips on average (+0.66 departures/hour when a station is empty, +0.67 returns/hour when it is full), yet keeping only trips where both stations were available barely changes the neighborhood clusters.

As you head home, you realize that those 600 stations aren’t just a way to get around, they’re a living map of how Chicago’s communities move, work, and adapt every day.
{: .ride-there}

</section>
