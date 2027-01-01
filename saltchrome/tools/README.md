# Rebuilding the model files

You only need this to pick other people or change how detailed the car is. In this folder:

    npm i three@0.170.0 meshoptimizer sharp three-mesh-bvh@0.7.8 && pip install pillow
    node people.mjs /path/to/Microsoft-Rocketbox
    node car.mjs /path/to/CarConcept.glb

`AV` at the top of `people.mjs` lists the people; the first is the player and the second the police officer.
