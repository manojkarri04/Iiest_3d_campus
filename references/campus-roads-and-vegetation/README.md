# Campus Roads And Vegetation

**Reconstruction confidence:** medium  
**Implementation:** src/game/world/Vegetation.tsx, Terrain.tsx

## Verified from the photographs
- Asphalt roads about 5 m wide with red-earth verges and **clipped hedges**.
- Avenue trees whose trunks are **lime-washed white with red bands** – on almost every road photo.
- Mixed canopy of mango, rain tree and neem with **royal/coconut palms**; white lamp standards.
- Tagore, Vivekananda and Sister Nivedita statues, the Badal Sarkar open-air stage and the 19th-century cemetery are modelled in `src/game/world/CampusLife.tsx`. The Tagore statue and cemetery use user-provided map coordinates; the cemetery's paneled concrete wall, grassy interior and varied grave markers are approximate reconstructions from the supplied photo. The Tagore model is placed on nearby free lakeshore ground, while other placements remain approximate where no mapped point is available. The Visvesvaraya statue is still not modelled.

## Not verified / known differences
Tree positions are procedural (OSM has no tree data); only the general character is matched. Road widths come from OSM highway classes, not measurement.

## Reference photographs (Wikimedia Commons, freely licensed)
| File | Author | Licence | Source |
|---|---|---|---|
| ![](campus__Badal_Sarkar_Open_Air_Stage_Site_2013_06_08_9323.jpg) [campus__Badal_Sarkar_Open_Air_Stage_Site_2013_06_08_9323.jpg](campus__Badal_Sarkar_Open_Air_Stage_Site_2013_06_08_9323.jpg) | Biswarup Ganguly | CC BY 3.0 | [Commons](https://commons.wikimedia.org/wiki/File:Badal_Sarkar_Open_Air_Stage_Site_-_Bengal_Engineering_and_Science_University_-_Sibpur_-_Howrah_2013-06-08_9323.JPG) |
| ![](campus__Campus_Road_2013_06_08_9317.jpg) [campus__Campus_Road_2013_06_08_9317.jpg](campus__Campus_Road_2013_06_08_9317.jpg) | Biswarup Ganguly | CC BY 3.0 | [Commons](https://commons.wikimedia.org/wiki/File:Campus_Road_-_Bengal_Engineering_and_Science_University_-_Sibpur_-_Howrah_2013-06-08_9317.JPG) |
| ![](campus__Campus_Road_2013_06_08_9318.jpg) [campus__Campus_Road_2013_06_08_9318.jpg](campus__Campus_Road_2013_06_08_9318.jpg) | Biswarup Ganguly | CC BY 3.0 | [Commons](https://commons.wikimedia.org/wiki/File:Campus_Road_-_Bengal_Engineering_and_Science_University_-_Sibpur_-_Howrah_2013-06-08_9318.JPG) |
| ![](campus__Campus_Road_2013_06_08_9319.jpg) [campus__Campus_Road_2013_06_08_9319.jpg](campus__Campus_Road_2013_06_08_9319.jpg) | Biswarup Ganguly | CC BY 3.0 | [Commons](https://commons.wikimedia.org/wiki/File:Campus_Road_-_Bengal_Engineering_and_Science_University_-_Sibpur_-_Howrah_2013-06-08_9319.JPG) |
| ![](campus__Chitrarekha_Sarani_2013_06_06_8574.jpg) [campus__Chitrarekha_Sarani_2013_06_06_8574.jpg](campus__Chitrarekha_Sarani_2013_06_06_8574.jpg) | Biswarup Ganguly | CC BY 3.0 | [Commons](https://commons.wikimedia.org/wiki/File:Chitrarekha_Sarani_-_Bengal_Engineering_and_Science_University_-_Sibpur_-_Howrah_2013-06-06_8574.JPG) |
| ![](campus__Mid_nineteenth_Century_Cemetery_2013_06_06_8577.jpg) [campus__Mid_nineteenth_Century_Cemetery_2013_06_06_8577.jpg](campus__Mid_nineteenth_Century_Cemetery_2013_06_06_8577.jpg) | Biswarup Ganguly | CC BY 3.0 | [Commons](https://commons.wikimedia.org/wiki/File:Mid-nineteenth_Century_Cemetery_-_Bengal_Engineering_and_Science_University_-_Sibpur_-_Howrah_2013-06-06_8577.JPG) |
| ![](campus__Smriti_Path_2013_06_08_9329.jpg) [campus__Smriti_Path_2013_06_08_9329.jpg](campus__Smriti_Path_2013_06_08_9329.jpg) | Biswarup Ganguly | CC BY 3.0 | [Commons](https://commons.wikimedia.org/wiki/File:Smriti_Path_-_Bengal_Engineering_and_Science_University_-_Sibpur_-_Howrah_2013-06-08_9329.JPG) |
| ![](campus__Swami_Vivekananda_Statue_2013_06_08_9331.jpg) [campus__Swami_Vivekananda_Statue_2013_06_08_9331.jpg](campus__Swami_Vivekananda_Statue_2013_06_08_9331.jpg) | Biswarup Ganguly | CC BY 3.0 | [Commons](https://commons.wikimedia.org/wiki/File:Swami_Vivekananda_Statue_-_Bengal_Engineering_and_Science_University_-_Sibpur_-_Howrah_2013-06-08_9331.JPG) |
| ![](tagore__Rabindranath_Tagore_Statue_2013_06_08_9321.jpg) [tagore__Rabindranath_Tagore_Statue_2013_06_08_9321.jpg](tagore__Rabindranath_Tagore_Statue_2013_06_08_9321.jpg) | Biswarup Ganguly | CC BY 3.0 | [Commons](https://commons.wikimedia.org/wiki/File:Rabindranath_Tagore_-_Statue_-_Bengal_Engineering_and_Science_University_-_Sibpur_-_Howrah_2013-06-08_9321.JPG) |
| ![](tagore__Rabindranath_Tagore_Statue_Area_2013_06_08_9320.jpg) [tagore__Rabindranath_Tagore_Statue_Area_2013_06_08_9320.jpg](tagore__Rabindranath_Tagore_Statue_Area_2013_06_08_9320.jpg) | Biswarup Ganguly | CC BY 3.0 | [Commons](https://commons.wikimedia.org/wiki/File:Rabindranath_Tagore_-_Statue_Area_-_Bengal_Engineering_and_Science_University_-_Sibpur_-_Howrah_2013-06-08_9320.JPG) |
| ![](nivedita__Margaret_Elizabeth_Noble_Statue_2013_06_08_9345.jpg) [nivedita__Margaret_Elizabeth_Noble_Statue_2013_06_08_9345.jpg](nivedita__Margaret_Elizabeth_Noble_Statue_2013_06_08_9345.jpg) | Biswarup Ganguly | CC BY 3.0 | [Commons](https://commons.wikimedia.org/wiki/File:Margaret_Elizabeth_Noble_-_Statue_-_Bengal_Engineering_and_Science_University_-_Sibpur_-_Howrah_2013-06-08_9345.JPG) |
| ![](nivedita__Margaret_Elizabeth_Noble_Statue_2013_06_08_9346.jpg) [nivedita__Margaret_Elizabeth_Noble_Statue_2013_06_08_9346.jpg](nivedita__Margaret_Elizabeth_Noble_Statue_2013_06_08_9346.jpg) | Biswarup Ganguly | CC BY 3.0 | [Commons](https://commons.wikimedia.org/wiki/File:Margaret_Elizabeth_Noble_-_Statue_-_Bengal_Engineering_and_Science_University_-_Sibpur_-_Howrah_2013-06-08_9346.JPG) |
