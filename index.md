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

[Start the ride](#unlock){: .scroll-cue}

</header>

<section class="stop" id="unlock" data-stop="unlock" markdown="1">

## Data Preparation

For now, you’re still in Lake View, and you spot several other stations on your way.
{: .ride-there}

Indeed! Divvy started in 2013 and grew into a network of around 600 stations. We combined the historical Divvy trip records from 2013 to 2019 into one big dataset of more than 21 million trips! What do they reveal about Chicago’s neighborhoods?

We use a dataset mapping Chicago’s 77 community areas, which you’ll see throughout the ride. Only 45 have recorded trip starts in our data, so we focus on those. There are also 28 stations outside the community area boundaries. Filtering out trips without a known community area at both ends removes roughly 110,000 trips, or 0.5% of the total. We group the remaining stations by community area. From now on, these are the areas we mean when we talk about neighborhoods.

</section>

<section class="stop" id="rhythms" data-stop="rhythms" markdown="1">

## Daily Rhythms

You continue south, toward the rain. It’s now 7:45, and the bike lanes are filling with people heading to work. Many are going in the same direction as you, toward the Loop. You start to wonder how bikes flow between communities.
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

10:00. You enter the Loop. The number of cyclists finally starts to drop, but many stations look full. Could the outer communities be running short of bikes? As you cycle along the quieter bike lanes, you wonder what would happen if the morning rush never ended. Would the Loop be completely overwhelmed?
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

12:30. About an hour after leaving the Loop, you’ve crossed the Near South Side and reached Douglas. The rain you saw earlier is pouring down, so you stop at a nearby Starbucks to let it pass and grab a bite. As you watch raindrops slide down the window, you spare a thought for the people still riding Divvy bikes in this weather.
{: .ride-there}

How much does rain affect bike use for Subscribers and Customers? We used weather reports from Chicago Midway Airport covering 2013 to 2019, treating them as representative of conditions across the city. We focused on May through October to reduce the influence of snow, ice and cold weather.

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

## Income per Trip

14:30. You continue riding south, keeping the lake on your left. You reach Hyde Park, where you decide to finally turn around and head inland. With its green parks and views of the lake, the neighborhood feels noticeably upscale, and you see a lot of bikes around you. As you enter Washington Park, the homes look more modest, and you pass far fewer bikes. Could there be a link between a neighborhood’s income and how much people use shared bikes?
{: .ride-there}

To explore the relationship between area income and bike usage, we pulled income data from Chicago’s official dataset. Because it uses census tracts rather than our community areas, we mapped each census tract to its corresponding community area. We used median household income, which is less sensitive to outliers than the mean, and accounted for population differences by computing a population-weighted estimate for each community area:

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

Although we don’t know where riders actually live, we can treat morning departures and evening arrivals as proxies for residents commuting from and returning to their home neighborhood. We calculated trips per 1,000 residents and compared them with our estimated median household income using Pearson correlation. The results show a positive correlation between both morning and evening trips and median income.
{: data-map-overview-resume=""}

*Note: We consider both 2013–2019 and 2017–2019 because 24 of the 45 areas only recorded their first departures in 2015 or 2016, so their totals cover fewer years. By 2017, all 45 areas were active.*

<div class="chart" data-chart="income"></div>

To look at this from another angle, we accounted for the number of stations in each area and how long they had been active by measuring departures per station per operating day, and correlated this metric with median income using Pearson correlation. We find a strong positive correlation of 0.81 (2013–2019) and 0.80 (2017–2019). Of course, these results do not show a causal relationship, as other factors, such as distance from downtown, could also play a role.
{: data-map-overview-end=""}

</section>

<section class="stop" id="groups" data-stop="groups" markdown="1">

## Mobility Profiles

17:30. You steer north, making your way back through the city. You peacefully go through Fuller Park, New City, and Bridgeport. When you arrive in the Lower West Side, you can’t help but think that all these communities seem to have the same bike flows. In each one, riders are heading home from the city center, in the opposite direction from you. Couldn’t all those neighborhoods be grouped under a single profile?
{: .ride-there}

To answer this question, we combined the mobility features we’ve studied so far across our four time windows: normalized net flow, stationary probability, and transition entropy (which measures how spread out the destination probabilities in our transition matrix are), giving 12 features in total. To visualize any similarities among the areas, we projected these standardized features onto a two-dimensional plot using PCA:

<div class="chart" data-chart="mobilityPca" data-source="{{ '/assets/figures/mobility-pca.html' | relative_url }}"></div>

Keep in mind, however, that these first two principal components explain only around 54% of the total variance.

To group the areas into clusters, we applied K-means and used the silhouette score to choose a meaningful number of clusters (k). First, we checked whether we could simplify the data with PCA: running K-means and computing silhouette scores on just the first two principal components (orange curve) yields higher scores overall while leaving out the remaining 46% of the variance. When we take those PCA-based clusters and re-evaluate their silhouette scores in the full 12-feature space (green curve), the scores are equal to or lower than those obtained by running K-means directly on all 12 standardized features (blue curve).

<div class="chart" data-chart="mobilitySilhouette" data-source="{{ '/assets/figures/silhouette-scores.png' | relative_url }}"></div>

We therefore kept all 12 features for our final clustering. On the blue curve, the highest silhouette score occurs at k=2 (0.374), which gives too few groups to describe Chicago’s mobility patterns. Among the other values, k=5 achieves the highest score (0.301), only slightly above k=4 (0.292), while allowing us to distinguish mobility patterns more clearly.

<div data-chart="mobilityResults"></div>

### Explore the five mobility profiles

<div class="map-overview-entry profile-map-entry">
  <button class="btn map-overview-open" type="button" data-map-overview-open aria-controls="map-overview-controls" aria-expanded="false" hidden><span data-map-overview-action>Explore profiles on the map</span> <span class="map-overview-open__icon" aria-hidden="true">↗</span></button>
</div>

We interpret the results as follows:

<div class="profile-cards" data-profile-cards markdown="1">

<div class="profile-card" data-profile-id="0" markdown="1">

#### Morning outflow and evening inflow

Cluster 0 has a median normalized flow of −0.188 in the morning and +0.137 in the evening. We might be dealing with mainly residential areas, where people leave in the morning and return home in the evening.

</div>

<div class="profile-card" data-profile-id="1" markdown="1">

#### Low transition entropy

Cluster 1 has the lowest median transition entropy in all four windows. Given the lower transition entropy, we might be looking at areas where people tend to travel to the same few destinations. We should also keep in mind that when we have very few departures from an area, we may simply observe fewer destinations, which can partly explain a low transition entropy.

</div>

<div class="profile-card" data-profile-id="2" markdown="1">

#### Evening concentration

Cluster 2 has the highest median stationary probability in the evening (0.125). Since we see a concentration of bikes in the evening, we wonder if these could be areas where people return home or go out after work.

</div>

<div class="profile-card" data-profile-id="3" markdown="1">

#### Outlier with strong flows

Cluster 3 contains only North Lawndale, with a normalized flow of +0.533 in the morning and −0.438 in the evening. However, we only recorded 9,286 departures from North Lawndale over the whole period, so these flows are based on very few trips. We therefore see North Lawndale as a low-volume outlier rather than a mobility pattern, and we do not try to interpret it. We will also see later that this group changes when we remove part of the trips.

</div>

<div class="profile-card" data-profile-id="4" markdown="1">

#### Morning concentration

Cluster 4 has the highest median stationary probability in the morning (0.330). Given the location of the Loop and Near North Side and the concentration of bikes in the morning, we would guess that many of these trips are work-related.

</div>

</div>

We can group 45 of Chicago’s 77 community areas using the recorded trips. The map leaves the other areas gray.
{: data-map-overview-resume="" data-map-overview-end=""}

</section>

<section class="stop" id="incomeProfiles" data-stop="incomeProfiles" markdown="1">

## Income and Profiles

19:00. All this cycling is starting to make you tired, so before the final stretch you stop in Chicago’s famous Little Italy for a good meal. Looking around at the lively restaurants and well-kept streets, the neighborhood feels noticeably more affluent than some of the areas you rode through earlier. It makes you wonder: could our mobility-based clusters also reflect differences in income across the city?
{: .ride-there}

To check whether our clustering has a real connection to Chicago’s socioeconomic divide, we compared our two previous analyses, that being the mobility clusters and each area’s median household income. Specifically, we used the Kruskal–Wallis test to see whether household income ranks differ across clusters.

<div class="chart" data-chart="incomeProfiles" data-source="{{ '/assets/figures/income-by-cluster.png' | relative_url }}"></div>

The outcome looks promising at first: Clusters 4 and 2 (of which Near West Side is part) show noticeably higher incomes, and the test across all five clusters gives p = 0.0002. However, a closer inspection reveals the limits of our study. In fact, Cluster 3 and Cluster 4 contain very few areas, and if we run an exploratory test removing Clusters 4 and 2 from the analysis, the remaining differences appear much weaker, with a p-value of 0.0399, though Cluster 3 consists of only a single area.

</section>

<section class="stop" id="stations" data-stop="stations" markdown="1">

## Station Availability

20:30. It’s finally time to dock your bike and end this long day exploring Chicago and its data. You ride back toward Lake View, where your journey began, and spot a Divvy station, only to realize at a closer glance that all the docks are full. You check the app and see that the closest open dock is just a bit north, in Uptown. How often does this happen?
{: .ride-there data-map="stations-detour"}

<div class="map-overview-entry">
  <button class="btn" type="button" data-dock-replay hidden>Replay the dock detour</button>
</div>

We analyze two similar scenarios: a docking station is full, so riders may dock at a nearby station, and a docking station is empty, so riders may pick up a bike at another station. To do this, we classify station availability as follows: an empty station has no bikes, a full station has no free docks, and an available station has at least one bike and one free dock. We skip out-of-service snapshots (using the status column), rows with zero bikes and zero free docks, and local times that we can’t resolve during clock changes.

We define two stations as nearby if they lie within a 500 m radius, and count how many trips start or end at nearby stations when a station has no bikes or is full, respectively, compared with when it is available. We compare the same station at the same hour and on the same day of the week within the same month and year (for example, two Mondays at 08:00 in June 2018), keeping only cases where both situations occur. Computing one difference per group and averaging across all groups, we find a clear result: roughly 0.66 more departures per hour at nearby stations when a station is empty, and 0.67 more returns per hour when it is full.

<div class="chart" data-chart="stationNearby"></div>

### Do the mobility profiles change?
{: data-map="stations-study"}

Let’s now check whether we get different clustering results when we account for dock availability. We run the clustering twice on trips that have station availability information: once using all such trips (including those involving full or empty stations), and once keeping only trips where both the start and end stations were available, while leaving all other parameters unchanged.

<div class="chart" data-chart="stationProfiles"></div>

<div class="map-overview-entry">
  <button class="btn map-overview-open" type="button" data-map-overview-open aria-controls="map-overview-controls" aria-expanded="false" hidden><span data-map-overview-action>Compare the profiles on the map</span> <span class="map-overview-open__icon" aria-hidden="true">↗</span></button>
</div>

The two runs on trips with availability information produce the same clusters. Compared with the original profiles from the full trip dataset, only Hermosa shifts into Cluster 3, a group we already noted as a low-volume outlier. This suggests that the mobility patterns we identified earlier are relatively stable despite local changes in station availability.
{: data-map-overview-resume=""}

You find an open dock in Uptown and click the bike into place. The ride is over, and there’s still plenty of Chicago left to explore.
{: .ride-there data-map-overview-end=""}

</section>

<section class="stop" id="conclusion" data-time="21:00" markdown="1">

## 9. Conclusion {#conclusion-heading}

*21.00 The day is coming to an end, you’re really tired but you’ve learnt lots of things while biking through Chicago. You lock your Divvy bike, look back at your long ride, and recap everything you’ve seen:*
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
