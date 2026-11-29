# Roku channel

This directory is the BrightScript channel. The display with discharge, water temperature, precipitation, the moon, the sun, and UV is the LG app in `webos-app/`. Run that app on the TV for the full screen.

The Roku channel reads USGS itself and draws the gage-height line on the device. It does not read GitHub Pages. Weather still comes from Open-Meteo. The site, coordinates, and stale thresholds are mirrored in `roku/source/config.bs` and `webos-app/js/config.js`.
