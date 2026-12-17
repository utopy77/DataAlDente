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

It’s a Friday morning in Lake View, Chicago. We’re in mid-June 2019, the perfect time to ride around the city. The sky is cloudy, and you can see rain in the far south, but it doesn’t bother you. COVID is still a word you haven’t heard. For now, everything is quiet, but it will get crowded very soon.
{: .lede}

You head toward one of the many Divvy stations around the city, unlock a bike, and start pedaling south. Zooming through the blocks, you begin to wonder how much these shared bikes can tell you about the neighborhoods of your beloved city. We’re going to help you find out, as benevolent, omniscient deities. No, not one of those AI assistants! It’s 2019, they haven’t taken over the world yet. Anyway, it’s going to be a long ride! You won’t lock the bike until tonight, and you’ll stop in eight places, each revealing something new about your city.

[Start the ride](#unlock){: .scroll-cue}

</header>

<section class="stop" id="unlock" data-stop="unlock" markdown="1">

## Data Preparation

For now, you’re still in Lake View, and you spot several other stations on your way.
{: .ride-there}

Indeed! Divvy started in 2013 and grew into a network of around 600 stations. We combined the historical Divvy trip records from 2013 to 2019 <a class="source-ref" href="#source-1" aria-label="Source 1, Divvy trip records">[1]</a> into one big dataset of more than 21 million trips! What do they reveal about Chicago’s neighborhoods?

We use a dataset mapping Chicago’s 77 community areas <a class="source-ref" href="#source-2" aria-label="Source 2, Chicago community area boundaries">[2]</a>, which you’ll see throughout the ride. Only 45 have recorded trip starts in our data, so we focus on those. We use historical Divvy station records <a class="source-ref" href="#source-3" aria-label="Source 3, historical Divvy station records">[3]</a> to locate the stations. There are 28 stations outside the community area boundaries. Filtering out trips without a known community area at both ends removes roughly 110,000 trips, or 0.5% of the total. We group the remaining stations by community area. From now on, these are the areas we mean when we talk about neighborhoods.

</section>

<section class="stop" id="rhythms" data-stop="rhythms" markdown="1">

## Daily Rhythms

You continue south, toward the rain. The bike lanes are filling with people heading to work. Many are going in the same direction as you, toward the Loop. You start to wonder how bikes flow between communities.
{: .ride-there}

We analyzed these movements using the normalized net flow for each area and hour.

<div class="formula" markdown="0">
<math display="block" aria-label="F equals arrivals minus departures divided by arrivals plus departures">
  <mi>F</mi><mo>=</mo>
  <mfrac><mrow><mi>A</mi><mo>−</mo><mi>D</mi></mrow><mrow><mi>A</mi><mo>+</mo><mi>D</mi></mrow></mfrac>
</math>
</div>

Here, <var>A</var> is the number of arrivals and <var>D</var> the number of departures. The flow is positive when more trips end than start in a community, reaching +1 when there are only arrivals and −1 when there are only departures. When there are zero trips, we set it to zero.

Over a typical week, flows in Lincoln Park and the Loop are almost opposite, especially on weekdays. Around 8 AM, Lincoln Park loses bikes and the Loop gains them. Around 5 PM, the pattern reverses. This suggests that commuting plays an important role in Divvy use.

<div class="chart rhythm-chart" data-chart="rhythms" data-source="{{ '/assets/figures/weekly-flows.png' | relative_url }}"></div>

To explore this idea, we compared hourly ride counts for Subscribers and Customers, Divvy’s term for casual riders. On weekdays, Subscribers show two clear peaks, around 8 AM and 5 PM. On weekends, both rider types follow more similar patterns, with most activity around the middle of the day.

<div class="chart rhythm-chart" data-chart="riderProfiles" data-source="{{ '/assets/figures/rider-profiles.png' | relative_url }}"></div>

This supports our commuting hypothesis, particularly for Subscribers. The Loop gains bikes in the morning and loses them in the evening, consistent with riders traveling to and from a job center. As those riders move around Chicago, they also redistribute its shared bikes. Let’s follow them into the Loop.

</section>

<section class="stop" id="flow" data-stop="flow" markdown="1">

## Bike Accumulation

You enter the Loop. The number of cyclists finally starts to drop, but many stations look full. Could the outer communities be running short of bikes? As you cycle along the quieter bike lanes, you wonder what would happen if the morning rush never ended. Would the Loop be completely overwhelmed?
{: .ride-there}

To answer your question, we selected four time windows.

- Weekday morning rush, 7–10 AM
- Weekday evening rush, 4–7 PM
- Friday–Saturday night, Friday at 9 PM to Saturday at 3 AM
- Weekend afternoon, 12–7 PM

For each window, we built a transition matrix containing the probability that a trip starting in one community ends in each of the others, or in the same community. We then calculated the long-run distribution that would result if bikes kept moving according to those same probabilities, with a small adjustment to let bikes escape otherwise isolated areas.

If the morning rush continued indefinitely, 41.0% of bikes would end up in the Loop. In the recorded trips, 30.5% of morning-rush arrivals are in the Loop.

<div class="chart" data-chart="flow" data-source="{{ '/assets/figures/arrival-shares.png' | relative_url }}"></div>

In the evening, the long-run share in the Loop falls to 5.8%, and the observed share of arrivals falls to 12.4%. Both figures shift in the same direction. The model gives a more extreme result because it repeats the same movement pattern indefinitely.
{: data-map="flow-evening" data-map-once="true"}

The daily commute redistributes bikes across Chicago, but the working day isn’t the only thing setting the pace. As you leave the Loop and head south, the weather is about to have its say.

</section>

<section class="stop" id="rain" data-stop="rain" markdown="1">

## Rain {#rain-heading}

About an hour after leaving the Loop, you’ve crossed the Near South Side and reached Douglas. The rain you saw earlier is pouring down, so you stop at a nearby Starbucks to let it pass and grab a bite. As you watch raindrops slide down the window, you spare a thought for the people still riding Divvy bikes in this weather.
{: .ride-there}

How much does rain affect bike use for Subscribers and Customers? We used weather reports from Chicago Midway Airport covering 2013 to 2019 <a class="source-ref" href="#source-4" aria-label="Source 4, NOAA weather observations">[4]</a>, treating them as representative of conditions across the city. We focused on May through October to reduce the influence of snow, ice and cold weather.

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

<div class="chart" data-chart="rain" data-source="{{ '/assets/figures/rain-rider-types.png' | relative_url }}"></div>

<div class="map-overview-entry">
  <button class="btn map-overview-open" type="button" data-map-overview-open aria-controls="map-overview-controls" aria-expanded="false" hidden><span data-map-overview-action>See rain across Chicago</span> <span class="map-overview-open__icon" aria-hidden="true">↗</span></button>
</div>

The gap between the two rider types is slightly larger during weekday rush hours (15.1 percentage points) than at the same hours on weekends (11.5 percentage points). Many Subscribers may have less flexibility if they cycle to work. We don’t know the purpose of each trip, and we haven’t tested whether the difference between the gaps could arise by chance.
{: #rain-map-reading data-map-overview-resume=""}

Subscribers seem more willing to keep cycling through the rain. Could transport costs be part of the reason? As you hop back on your bike, you start to wonder how bike use relates to income across Chicago’s neighborhoods.
{: #rain-ride-on data-map-overview-end=""}

</section>

<section class="stop" id="income" data-stop="income" markdown="1">

## Income vs Ridership

You ride south with the lake on your left, then turn inland. Along the lakefront, you pass green parks and plenty of bikes. Farther inland, the homes look more modest and you see fewer riders. Does shared-bike use vary with neighborhood income?
{: .ride-there}

We use 2014–2018 American Community Survey estimates for Chicago <a class="source-ref" href="#source-5" aria-label="Source 5, American Community Survey">[5]</a>. The survey reports median household income by census tract. We use the 2018 TIGER/Line boundaries <a class="source-ref" href="#source-6" aria-label="Source 6, TIGER/Line census tract boundaries">[6]</a> to assign each tract to a community area. We then estimate household income for each area by weighting each tract’s median by its population.

<div class="formula" markdown="0">
<math display="block" aria-label="Estimated household income equals the sum of each tract's population times its median household income, divided by total population">
  <mi>I</mi><mo>=</mo>
  <mfrac>
    <mrow><msub><mo>∑</mo><mi>i</mi></msub><msub><mi>p</mi><mi>i</mi></msub><msub><mi>I</mi><mi>i</mi></msub></mrow>
    <mrow><msub><mo>∑</mo><mi>i</mi></msub><msub><mi>p</mi><mi>i</mi></msub></mrow>
  </mfrac>
</math>
</div>

Here, <var>p</var><sub>i</sub> is the population of tract <var>i</var> and <var>I</var><sub>i</sub> is its median household income.

<div class="map-overview-entry">
  <button class="btn map-overview-open" type="button" data-map-overview-open aria-controls="map-overview-controls" aria-expanded="false" hidden><span data-map-overview-action>See household income across Chicago</span> <span class="map-overview-open__icon" aria-hidden="true">↗</span></button>
</div>

We use weekday morning departures and evening arrivals as rough indicators of trips from and back toward home. Where individual riders live is unknown. For each community area, we count trips per 1,000 residents and use Pearson’s correlation to compare those rates with estimated household income.
{: data-map-overview-resume=""}

*We compare 2013–2019 with 2017–2019 because 24 of the 45 areas recorded their first departures in 2015 or 2016. All 45 had recorded departures by 2017.*

<div class="chart" data-chart="income"></div>

Both trip rates are positively correlated with income. For morning departures, the correlation is **0.65** in 2013–2019 and **0.66** in 2017–2019. For evening arrivals, it is **0.71** in both periods.

We also compare **departures per station per operating day** with income to account for the number of stations and how long they were active. We estimate operating days from each station’s first and last recorded departures. The correlation is **0.81** in 2013–2019 and **0.80** in 2017–2019. Other factors, such as distance from downtown, may also help explain the relationship.
{: data-map-overview-end=""}

</section>

<section class="stop" id="groups" data-stop="groups" markdown="1">

## Mobility Profiles

You decide it’s time to head back, so you turn north and pedal through a few new neighborhoods until you reach the Lower West Side. You see people heading home from downtown. Could you group Chicago’s neighborhoods by how bikes move through them?
{: .ride-there}

We use three measures from earlier in the ride. Net flow tells us whether more bikes arrive or leave. Stationary probability estimates where bikes would accumulate if the same travel pattern kept repeating. Transition entropy measures how widely departing rides spread across destinations. We calculate each measure for four time windows, giving us 12 features for each community area, and standardize them so they contribute on a comparable scale.

Principal component analysis (PCA) projects the 12 features onto two axes so we can see which neighborhoods appear close together. Those two axes capture 53.8% of the variation.

<div class="chart" data-chart="mobilityPca" data-source="{{ '/assets/figures/mobility-pca.html' | relative_url }}"></div>

We use K-means to group neighborhoods with similar features. To compare different numbers of groups, we use the silhouette score. A higher score means neighborhoods tend to be closer to others in their own group and farther from the next closest group.

<div class="chart" data-chart="mobilitySilhouette" data-source="{{ '/assets/figures/silhouette-scores.png' | relative_url }}"></div>

The orange line scores groups fitted on the two PCA axes. Those axes explain about 54% of the variation, so we also score the same groups using distances across all 12 features (green). The blue line shows K-means both fitted and scored on all 12 features. For five groups, the blue score is 0.301 and the green score is 0.151, so we use all 12 standardized features for the final fit.

Two groups give the highest score (0.374). Among the remaining options, five score highest (0.301), just ahead of four (0.292). We choose five so we can distinguish more travel patterns.

<div data-chart="mobilityResults"></div>

### Explore the five mobility profiles

<div class="map-overview-entry profile-map-entry">
  <button class="btn map-overview-open" type="button" data-map-overview-open aria-controls="map-overview-controls" aria-expanded="false" hidden><span data-map-overview-action>Explore profiles on the map</span> <span class="map-overview-open__icon" aria-hidden="true">↗</span></button>
</div>

<div class="profile-cards" data-profile-cards markdown="1">

<div class="profile-card" data-profile-id="0" markdown="1">

#### Morning outflow and evening inflow

The median normalized flow is −0.188 in the morning and +0.137 in the evening. The Lower West Side is part of this group. The pattern could reflect residential neighborhoods where riders leave in the morning and return home in the evening.

</div>

<div class="profile-card" data-profile-id="1" markdown="1">

#### Low transition entropy

This group has the lowest median transition entropy in all four time windows. Riders may tend to go to the same few destinations. Areas with few recorded departures can also have fewer observed destinations, which may partly explain the low entropy.

</div>

<div class="profile-card" data-profile-id="2" markdown="1">

#### Evening concentration

These four areas have the highest median stationary probability in the evening (0.125). The evening concentration could reflect people returning home or going out after work.

</div>

<div class="profile-card" data-profile-id="3" markdown="1">

#### Strong morning inflow and evening outflow

North Lawndale is the only area in this group. Its normalized flow is +0.533 in the morning and −0.438 in the evening. We recorded 9,286 departures there over the whole period, so we treat it as a low-volume outlier. Later in the ride, we see that the group changes when we remove some trips.

</div>

<div class="profile-card" data-profile-id="4" markdown="1">

#### Morning concentration

The Loop and Near North Side have the highest median stationary probability in the morning (0.330). Given their downtown location and the concentration of bikes in the morning, many of these trips may be work-related.

</div>

</div>

We can group 45 of Chicago’s 77 community areas using the recorded trips. The map leaves the other areas gray. As you ride on, you wonder whether the groups also differ in income.
{: data-map-overview-resume="" data-map-overview-end=""}

</section>

<section class="stop" id="incomeProfiles" data-stop="incomeProfiles" markdown="1">

## Income and Profiles

All this cycling is starting to make you tired, so before the final stretch you stop for dinner in Little Italy, on the Near West Side. The restaurants are busy, and the streets feel more affluent than some of those you rode through earlier. It makes you wonder whether the mobility profiles you found also reflect differences in income across Chicago.
{: .ride-there}

We compared the five mobility clusters with the estimated household income of each community area. The **Kruskal–Wallis test** ranks the area incomes and checks whether those ranks differ across clusters. Since some groups contain very few areas, we estimated the p-value by shuffling incomes between groups 100,000 times while keeping the group sizes fixed.

<div class="chart" data-chart="incomeProfiles" data-source="{{ '/assets/figures/income-by-cluster.png' | relative_url }}"></div>

Clusters 4 and 2 have the highest median incomes, at about $105,000 and $97,000 respectively. Near West Side is in Cluster 2. Across all five groups, the test gives **p = 0.0002**. Some groups are small. Cluster 4 contains two areas, and Cluster 3 contains only North Lawndale.

When we remove the two groups with the highest medians, the differences are much weaker (**p = 0.0399**). We chose which groups to remove after seeing the results, and one of the three remaining groups contains just one area, so we treat this comparison as exploratory.

</section>

<section class="stop" id="stations" data-stop="stations" markdown="1">

## Station Availability

It’s finally time to dock your bike. You stop at a Divvy station in Lake View, but every dock is full. The app shows three other nearby stations are full too. The nearest free dock is a few blocks north on Sheridan Road, in Uptown. How often do riders face a detour like this?
{: .ride-there}

We look at two situations. Riders arriving at a full station may have to return their bike nearby. Riders arriving at an empty station may have to pick up a bike elsewhere. A station is **empty** if it has no bikes, **full** if it has no free docks, and **available** if it has at least one bike and one free dock. For each hour, we use the latest usable snapshot from the historical station records <a class="source-ref" href="#source-3" aria-label="Source 3, historical Divvy station records">[3]</a> within the 15 minutes leading up to and including the start of that hour. We skip out-of-service snapshots, records with zero bikes and zero free docks, and local times we can’t resolve during clock changes.

We count trips at other stations within 500 metres in a straight line. We compare the same station at the same hour and on the same weekday, within the same month and year. For example, we might compare two Mondays at 08:00 in June 2018, one when the station was empty and one when it was available. We keep groups where both conditions occurred, calculate the difference for each group, and average those differences.

<div class="chart" data-chart="stationNearby"></div>

Nearby stations saw about **0.66 more departures per hour** when a station was empty and **0.67 more returns per hour** when it was full. A busy period can change availability and increase trips nearby at the same time, so these averages alone can’t tell us whether individual riders switched stations.

### Do the mobility profiles change?
{: data-detour-end=""}

We run the same five-cluster analysis twice. The first run includes all trips with availability snapshots at both ends, including full or empty stations. The second keeps only trips for which both stations had a bike and a free dock at the start of their respective hours. We use the same 45 areas and the same 12 features in both runs.

<div class="chart" data-chart="stationProfiles"></div>

<div class="map-overview-entry">
  <button class="btn map-overview-open" type="button" data-map-overview-open aria-controls="map-overview-controls" aria-expanded="false" hidden><span data-map-overview-action>Compare the profiles on the map</span> <span class="map-overview-open__icon" aria-hidden="true">↗</span></button>
</div>

The two availability runs produce the same groups. All 388 pairs of areas grouped together in the first run are still together in the second. Compared with the original profiles from the full trip dataset, only Hermosa moves, joining North Lawndale in Cluster 3. That small group is sensitive to which trips we include. The broader mobility patterns hold up when we account for station availability.
{: data-map-overview-resume=""}

You find an open dock in Uptown and click the bike into place. The ride is over, and there’s still plenty of Chicago left to explore.
{: .ride-there data-map-overview-end=""}

</section>

<section class="stop" id="conclusion" data-time="21:00" markdown="1">

## 9. Conclusion {#conclusion-heading}

*The day is coming to an end, you’re really tired but you’ve learnt lots of things while biking through Chicago. You lock your Divvy bike, look back at your long ride, and recap everything you’ve seen:*
{: .ride-there}

- **Commuting sets the city’s pulse:** Across more than 21 million trips in 45 active community areas, Subscribers drive sharp weekday morning and evening peaks, moving bikes out of residential areas like Lincoln Park and into the Loop.
- **Flows concentrate bikes downtown:** Transition-matrix modeling shows how heavily the morning rush pushes bikes toward the Loop (accounting for 30.5% of observed morning arrivals, and 41% in our long-run model).
- **Weather hits casual riders harder:** Rain reduces trips across every neighborhood, but Customers drop much more sharply (56% overall) than Subscribers (39%), especially during weekday rush hours.
- **Usage aligns with income, with caveats:** Neighborhoods with higher median household income show higher bike activity, particularly in trips per station per day (correlation of 0.81 in 2013–2019 and 0.80 in 2017–2019), though factors like distance from downtown may also play a role.
- **Exploratory mobility profiles and income links:** Clustering areas on flow, concentration, and entropy points to five broad mobility profiles, though with modest separation (silhouette score of 0.301) and sensitivity to low-volume outliers (like North Lawndale). Similarly, any link between these clusters and median income appears largely driven by Clusters 2 and 4 rather than a clear pattern across the whole city.
- **Local dock limits don’t break the bigger picture:** Empty or full stations spill over onto nearby docks within 500 m (+0.66 departures/hour when empty, +0.67 returns/hour when full), yet filtering out those trips barely changes the neighborhood clusters.

*As you head home, you realize that those 600 stations aren’t just a way to get around, they’re a living map of how Chicago’s communities move, work, and adapt every day.*
{: .ride-there}

</section>
